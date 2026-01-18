import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import fss from 'fs'; // Sync fs for stream checks
import dotenv from 'dotenv';
import multer from 'multer';
import archiver from 'archiver';

// --- Server Setup ---
dotenv.config();
const app = express();
const PORT = process.env.PORT || 9090;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Middleware ---
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- Serve Static Files ---
// This tells Express to serve files like style.css and script.js from the main directory.
app.use(express.static(__dirname));

// --- Configuration & Security ---
const MAX_TEXT_PREVIEW_SIZE = 2 * 1024 * 1024; // 2MB

// ... (rootFolders parsing) ...
let rootFolders = [];
try {
  const foldersConfig = JSON.parse(process.env.SHARED_FOLDERS_JSON || '[]');
  rootFolders = foldersConfig.map(folder => ({
    name: folder.name,
    path: path.resolve(folder.path) // Resolve to an absolute path
  }));
  console.log("Serving the following folders:");
  rootFolders.forEach(f => console.log(`- ${f.name}: ${f.path}`));
} catch (e) {
  console.error("Error parsing SHARED_FOLDERS_JSON from .env file.", e);
  console.error("Please ensure it's a valid JSON array of objects, e.g.:");
  console.error('[{"name": "Documents", "path": "C:/Users/You/Documents"}, {"name": "Music", "path": "/home/you/Music"}]');
  process.exit(1);
}

// ... (getSafePath function) ...
function getSafePath(rootName, userSubPath) {
  const root = rootFolders.find(f => f.name === rootName);
  if (!root) {
    return { isSafe: false, fullPath: null, error: "Root folder not found", rootPath: null };
  }

  const rootPath = root.path;
  const normalizedSubPath = path.normalize(userSubPath || '').replace(/^(\.\.(\/|\\|$))+/, '');
  const intendedPath = path.join(rootPath, normalizedSubPath);
  const resolvedPath = path.resolve(intendedPath);

  if (!resolvedPath.startsWith(rootPath)) {
    console.warn(`Access Denied: Attempt to access path outside root. Root: ${rootPath}, Attempted: ${resolvedPath}`);
    return { isSafe: false, fullPath: null, error: "Access Denied", rootPath };
  }

  return { isSafe: true, fullPath: resolvedPath, error: null, rootPath };
}


// --- Multer (File Upload) Setup ---
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    // Get path from the query string (more reliable than req.body here)
    const { root, subpath } = req.query;
    const { isSafe, fullPath, error } = getSafePath(root, subpath);

    if (isSafe) {
      // Ensure directory exists
      try {
        await fs.mkdir(fullPath, { recursive: true });
        cb(null, fullPath);
      } catch (mkdirError) {
        cb(new Error("Failed to create directory for upload."));
      }
    } else {
      cb(new Error(error || "Invalid upload path"));
    }
  },
  filename: (req, file, cb) => {
    // Note: This will overwrite existing files.
    cb(null, file.originalname);
  }
});
const upload = multer({ storage: storage });

// --- API Endpoints ---

// GET / : Serve the main HTML frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// GET /api/roots : List the available root folders
app.get('/api/roots', (req, res) => {
  res.json(rootFolders.map(f => f.name));
});

// GET /api/browse : List files and folders in a directory
app.get('/api/browse', async (req, res) => {
  const { root, subpath } = req.query;
  const { isSafe, fullPath, error } = getSafePath(root, subpath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  try {
    const items = await fs.readdir(fullPath, { withFileTypes: true });
    const files = items.map(item => ({
      name: item.name,
      isDirectory: item.isDirectory(),
    })).sort((a, b) => {
      // Sort directories first, then files, alphabetically
      if (a.isDirectory !== b.isDirectory) {
        return a.isDirectory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });
    res.json(files);
  } catch (err) {
    console.error("Error reading directory:", err);
    res.status(500).json({ error: "Failed to read directory. Does it exist?" });
  }
});

// POST /api/upload : Handle file uploads
app.post('/api/upload', upload.array('files'), (req, res) => {
  res.json({ success: true, message: 'Files uploaded successfully' });
}, (error, req, res, next) => {
  res.status(400).json({ error: error.message });
});

// POST /api/create-folder : Create a new folder
app.post('/api/create-folder', async (req, res) => {
  const { root, subpath, name } = req.body;
  
  if (!name || name.includes('/') || name.includes('\\') || name.startsWith('.')) {
    return res.status(400).json({ error: "Invalid folder name." });
  }

  const folderPath = path.join(subpath || '', name);
  const { isSafe, fullPath, error } = getSafePath(root, folderPath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  try {
    try {
      await fs.access(fullPath);
      return res.status(409).json({ error: "A folder with this name already exists." });
    } catch (e) {
      // Doesn't exist, OK to create
    }

    await fs.mkdir(fullPath, { recursive: true });
    res.json({ success: true, message: 'Folder created' });
  } catch (err) {
    console.error("Error creating folder:", err);
    res.status(500).json({ error: "Failed to create folder." });
  }
});

// DELETE /api/delete : Delete a file or folder
app.delete('/api/delete', async (req, res) => {
  const { root, subpath } = req.body; // subpath is the full path from root
  const { isSafe, fullPath, error, rootPath } = getSafePath(root, subpath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  if (fullPath === rootPath) {
    return res.status(400).json({ error: "Cannot delete the root folder." });
  }

  try {
    await fs.rm(fullPath, { recursive: true, force: true });
    res.json({ success: true, message: 'Item deleted' });
  } catch (err) {
    console.error("Error deleting item:", err);
    res.status(500).json({ error: "Failed to delete item." });
  }
});

// POST /api/paste : Copy or Move a file/folder
app.post('/api/paste', async (req, res) => {
  const { clipboard, destination } = req.body;
  
  if (!clipboard || !destination) {
    return res.status(400).json({ error: "Invalid paste request." });
  }

  const pasteItems = Array.isArray(clipboard) ? clipboard : [clipboard];
  
  try {
    for (const item of pasteItems) {
      const sourceItemPath = path.join(item.subpath, item.name);
      const { isSafe: isSourceSafe, fullPath: sourcePath } = getSafePath(item.root, sourceItemPath);
      
      const destItemPath = path.join(destination.subpath, item.name);
      const { isSafe: isDestSafe, fullPath: destPath } = getSafePath(destination.root, destItemPath);

      if (!isSourceSafe || !isDestSafe) {
        throw new Error(`Access Denied for ${item.name}`);
      }
      
      if (destPath.startsWith(sourcePath) && sourcePath !== destPath) {
          throw new Error(`Cannot paste "${item.name}" into itself.`);
      }

      try {
        await fs.access(destPath);
        throw new Error(`"${item.name}" already exists at the destination.`);
      } catch (e) {
        // Good, does not exist
      }

      if (item.action === 'cut') {
        try {
          await fs.rename(sourcePath, destPath);
        } catch (err) {
          if (err.code === 'EXDEV') {
            console.warn("Cross-device move detected. Falling back to copy+delete.");
            await fs.cp(sourcePath, destPath, { recursive: true });
            await fs.rm(sourcePath, { recursive: true, force: true });
          } else {
            throw err;
          }
        }
      } else {
        await fs.cp(sourcePath, destPath, { recursive: true });
      }
    }
    
    res.json({ success: true, message: `Pasted ${pasteItems.length} item(s)` });

  } catch (err) {
    console.error(`Paste error:`, err);
    res.status(500).json({ error: err.message || `Failed to paste item(s).` });
  }
});


// GET /api/download-file : Download a single file
// UPDATED: Now supports 'preview' query param to serve file inline
app.get('/api/download-file', async (req, res) => {
  const { root, subpath, preview } = req.query; // Added preview
  const { isSafe, fullPath, error } = getSafePath(root, subpath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  try {
    const stats = await fs.stat(fullPath);
    if (stats.isDirectory()) {
      return res.status(400).json({ error: "Cannot download a directory as a file." });
    }
    
    // If preview=true, serve inline (allows browser streaming/seeking)
    // Otherwise, force download (attachment)
    if (preview === 'true') {
        res.sendFile(fullPath);
    } else {
        res.download(fullPath, path.basename(fullPath));
    }
  } catch (err) {
    console.error("Error downloading file:", err);
    res.status(404).json({ error: "File not found." });
  }
});

// --- NEW ENDPOINTS ---

// POST /api/rename : Rename a file or folder
app.post('/api/rename', async (req, res) => {
  const { root, subpath, oldName, newName } = req.body;

  if (!newName || newName.includes('/') || newName.includes('\\') || newName.startsWith('.')) {
    return res.status(400).json({ error: "Invalid new name." });
  }

  const { isSafe: isOldSafe, fullPath: oldPath } = getSafePath(root, path.join(subpath, oldName));
  const { isSafe: isNewSafe, fullPath: newPath } = getSafePath(root, path.join(subpath, newName));

  if (!isOldSafe || !isNewSafe) {
    return res.status(403).json({ error: "Access Denied." });
  }

  try {
    // Check if new path already exists
    try {
      await fs.access(newPath);
      return res.status(409).json({ error: "An item with this name already exists." });
    } catch (e) {
      // Good, does not exist
    }

    await fs.rename(oldPath, newPath);
    res.json({ success: true, message: "Item renamed." });
  } catch (err) {
    console.error("Rename error:", err);
    res.status(500).json({ error: "Failed to rename item." });
  }
});

// GET /api/properties : Get stats for a file or folder
app.get('/api/properties', async (req, res) => {
  const { root, subpath } = req.query;
  const { isSafe, fullPath, error } = getSafePath(root, subpath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  try {
    const stats = await fs.stat(fullPath);
    let itemData = {
      name: path.basename(fullPath),
      path: subpath,
      size: stats.size,
      isDirectory: stats.isDirectory(),
      mtime: stats.mtime,
      birthtime: stats.birthtime,
      itemCount: null,
    };

    if (stats.isDirectory()) {
      const items = await fs.readdir(fullPath);
      itemData.itemCount = items.length;
    }
    
    res.json(itemData);
  } catch (err) {
    console.error("Properties error:", err);
    res.status(500).json({ error: "Failed to get properties." });
  }
});

// GET /api/get-content : Get text content for preview
app.get('/api/get-content', async (req, res) => {
  const { root, subpath } = req.query;
  const { isSafe, fullPath, error } = getSafePath(root, subpath);

  if (!isSafe) {
    return res.status(403).json({ error: error || "Access Denied" });
  }

  try {
    const stats = await fs.stat(fullPath);
    if (stats.isDirectory()) {
      return res.status(400).json({ error: "Cannot preview a directory." });
    }
    if (stats.size > MAX_TEXT_PREVIEW_SIZE) {
      return res.status(413).json({ error: `File is too large to preview (Max: ${MAX_TEXT_PREVIEW_SIZE / 1024 / 1024}MB)` });
    }

    const content = await fs.readFile(fullPath, 'utf-8');
    res.json({ content: content, name: path.basename(fullPath) });
  } catch (err) {
    console.error("Get content error:", err);
    res.status(500).json({ error: "Failed to read file content." });
  }
});

// POST /api/batch-delete : Delete multiple items
app.post('/api/batch-delete', async (req, res) => {
  const { root, items } = req.body; // items = [{ name: '...', isDirectory: true, subpath: '...' }]

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "No items specified for deletion." });
  }

  const errors = [];
  let successCount = 0;

  for (const item of items) {
    const itemPath = path.join(item.subpath, item.name);
    const { isSafe, fullPath, rootPath } = getSafePath(root, itemPath);

    if (!isSafe || fullPath === rootPath) {
      errors.push(`Access denied for "${item.name}"`);
      continue;
    }

    try {
      await fs.rm(fullPath, { recursive: true, force: true });
      successCount++;
    } catch (err) {
      console.error(`Batch delete error for ${item.name}:`, err);
      errors.push(`Failed to delete "${item.name}"`);
    }
  }

  res.json({
    success: errors.length === 0,
    message: `Deleted ${successCount} item(s).`,
    errors: errors
  });
});

// POST /api/download-zip : Download multiple items as a zip
app.post('/api/download-zip', async (req, res) => {
  const { root, items } = req.body; // items = [{ name: '...', isDirectory: true, subpath: '...' }]

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "No items specified for download." });
  }
  
  const zipName = items.length === 1 ? `${items[0].name}.zip` : `${root}_Archive.zip`;
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename=${zipName}`);

  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.on('error', (err) => res.status(500).send({ error: err.message }));
  archive.pipe(res);

  try {
    for (const item of items) {
      const itemPath = path.join(item.subpath, item.name);
      const { isSafe, fullPath } = getSafePath(root, itemPath);

      if (!isSafe) {
        console.warn(`Skipping unsafe path in zip: ${item.name}`);
        continue;
      }
      
      const stats = await fs.stat(fullPath);
      if (stats.isDirectory()) {
        archive.directory(fullPath, item.name);
      } else {
        archive.file(fullPath, { name: item.name });
      }
    }
    await archive.finalize();
  } catch (err) {
    console.error("Zip error:", err);
    res.status(500).json({ error: "Failed to create zip archive." });
  }
});


// --- Start Server ---
app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});