// --- State ---
const appState = {
  currentRoot: null,
  currentPath: [], // An array of path segments, e.g., ['Music', 'Rock']
  isLoading: false,
  selection: new Set(), // For multi-select
  lastClickedIndex: -1, // For Shift-click
  clipboard: null, // For copy/cut/paste
  fileListCache: [], // Cache of current file list for shift-click
  isSelectMode: false, // For new "Select" mode
};

// --- DOM Elements ---
const dom = {
  sidebar: document.getElementById('sidebar'),
  sidebarOverlay: document.getElementById('sidebar-overlay'),
  menuToggleBtn: document.getElementById('menu-toggle-btn'),
  rootFolderList: document.getElementById('root-folder-list'),
  breadcrumbNav: document.getElementById('breadcrumb-nav'),
  fileList: document.getElementById('file-list'),
  fileListContainer: document.getElementById('file-list-container'),
  fileListPlaceholder: document.getElementById('file-list-placeholder'),
  headerActions: document.getElementById('header-actions'),
  batchActionBar: document.getElementById('batch-action-bar'),
  selectionCount: document.getElementById('selection-count'),
  batchCopyBtn: document.getElementById('batch-copy-btn'),
  batchCutBtn: document.getElementById('batch-cut-btn'),
  batchDownloadBtn: document.getElementById('batch-download-btn'),
  batchDeleteBtn: document.getElementById('batch-delete-btn'),
  folderActionButtons: [
    document.getElementById('show-create-folder-btn'), 
    document.getElementById('show-upload-btn'),
    document.getElementById('select-mode-btn') // Add select button
  ],
  pasteBtn: document.getElementById('paste-btn'),
  selectModeBtn: document.getElementById('select-mode-btn'),
  loadingOverlay: document.getElementById('loading-overlay'),
  
  uploadModal: document.getElementById('upload-modal'),
  showUploadBtn: document.getElementById('show-upload-btn'),
  closeUploadModalBtn: document.getElementById('close-upload-modal'),
  cancelUploadBtn: document.getElementById('cancel-upload-btn'),
  uploadForm: document.getElementById('upload-form'),
  fileUploadInput: document.getElementById('file-upload-input'),
  
  uploadProgressModal: document.getElementById('upload-progress-modal'),
  uploadProgressText: document.getElementById('upload-progress-text'),
  uploadProgressBar: document.getElementById('upload-progress-bar'),

  createFolderModal: document.getElementById('create-folder-modal'),
  showCreateFolderBtn: document.getElementById('show-create-folder-btn'),
  closeCreateFolderModalBtn: document.getElementById('close-create-folder-modal'),
  cancelCreateFolderBtn: document.getElementById('cancel-create-folder-btn'),
  createFolderForm: document.getElementById('create-folder-form'),
  folderNameInput: document.getElementById('folder-name-input'),
  
  previewModal: document.getElementById('preview-modal'),
  closePreviewModal: document.getElementById('close-preview-modal'),
  previewTitle: document.getElementById('preview-title'),
  previewContent: document.getElementById('preview-content'),
  previewDownloadBtn: document.getElementById('preview-download-btn'),
  
  propertiesModal: document.getElementById('properties-modal'),
  closePropertiesModal: document.getElementById('close-properties-modal'),

  toast: document.getElementById('toast'),
  toastContent: document.getElementById('toast-content'),
  toastIcon: document.getElementById('toast-icon'),
  toastMessage: document.getElementById('toast-message'),
  toastClose: document.getElementById('toast-close'),
  
  contextMenu: document.getElementById('context-menu'),
};

// --- Utility Functions ---

/**
 * Shows or hides the global loading spinner.
 * @param {boolean} show
 */
function setLoading(show) {
  appState.isLoading = show;
  dom.loadingOverlay.classList.toggle('hidden', !show);
}

/**
 * Shows a toast notification.
 * @param {string} message
 * @param {'success' | 'error'} type
 */
function showToast(message, type = 'success') {
  dom.toastMessage.textContent = message;
  dom.toastIcon.classList.remove('text-green-500', 'bg-green-100', 'text-red-500', 'bg-red-100');
  if (type === 'success') {
    dom.toastIcon.classList.add('text-green-500', 'bg-green-100');
    dom.toastIcon.innerHTML = '<i data-lucide="check" class="w-5 h-5"></i>';
  } else {
    dom.toastIcon.classList.add('text-red-500', 'bg-red-100');
    dom.toastIcon.innerHTML = '<i data-lucide="alert-triangle" class="w-5 h-5"></i>';
  }
  lucide.createIcons();
  dom.toast.classList.remove('hidden');
  setTimeout(() => { dom.toast.classList.add('hidden'); }, 3000);
}

/**
 * Re-renders all lucide icons on the page.
 */
function renderIcons() {
  lucide.createIcons();
}

/**
 * Gets the current path as a string (e.g., "Music/Rock").
 * @returns {string}
 */
function getCurrentPathString() {
  return appState.currentPath.join('/');
}

/**
 * Disables or enables the folder action buttons (Upload, Create, Select).
 * @param {boolean} disabled
 */
function setFolderActionButtonsDisabled(disabled) {
  dom.folderActionButtons.forEach(btn => btn.disabled = disabled);
  dom.pasteBtn.disabled = !appState.clipboard;
}

function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, function(m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
  });
}

/**
 * Gets an item's data from the cache by its name.
 * @param {string} name
 * @returns {{name: string, isDirectory: boolean, subpath: string} | null}
 */
function getItemDataByName(name) {
  const item = appState.fileListCache.find(f => f.name === name);
  if (!item) return null;
  return { ...item, subpath: getCurrentPathString() };
}

/**
 * Gets data for all selected items.
 * @returns {Array<{name: string, isDirectory: boolean, subpath: string}>}
 */
function getSelectedItemsData() {
  return Array.from(appState.selection).map(name => getItemDataByName(name)).filter(Boolean);
}

// --- UI Update Functions ---

/**
 * Toggles the mobile sidebar.
 * @param {boolean} [forceOpen] - Optional: force the state.
 */
function toggleSidebar(forceOpen) {
  const isOpen = forceOpen !== undefined ? forceOpen : !dom.sidebar.classList.contains('is-open');
  dom.sidebar.classList.toggle('is-open', isOpen);
  dom.sidebarOverlay.classList.toggle('hidden', !isOpen);
}

/**
 * Toggles the "Select Mode".
 * @param {boolean} [forceOn] - Optional: force the state.
 */
function toggleSelectMode(forceOn = false) {
  const turningOn = forceOn || !appState.isSelectMode;
  appState.isSelectMode = turningOn;
  document.body.classList.toggle('selection-mode', appState.isSelectMode);

  if (appState.isSelectMode) {
    dom.selectModeBtn.innerHTML = '<i data-lucide="x" class="w-4 h-4"></i> <span class="hidden md:inline">Cancel</span>';
    dom.selectModeBtn.title = "Cancel Selection";
  } else {
    dom.selectModeBtn.innerHTML = '<i data-lucide="check-square" class="w-4 h-4"></i> <span class="hidden md:inline">Select</span>';
    dom.selectModeBtn.title = "Select Items";
    appState.selection.clear();
    updateFileUIVisuals(); // This will hide batch bar
  }
  renderIcons();
}

/**
 * Clears selection, clipboard, etc. when navigating.
 */
function resetUIState() {
  appState.selection.clear();
  appState.lastClickedIndex = -1;
  if (appState.isSelectMode) {
    toggleSelectMode(); // This will turn off select mode and update visuals
  }
  updateBatchActionBar();
}

/**
 * Updates the visual state of file items based on clipboard and selection.
 */
function updateFileUIVisuals() {
  dom.fileList.querySelectorAll('li[data-item-name]').forEach(li => {
    const itemName = li.dataset.itemName;
    // Selection
    li.classList.toggle('selected', appState.selection.has(itemName));
    const checkbox = li.querySelector('.item-checkbox');
    if (checkbox) {
      checkbox.checked = appState.selection.has(itemName);
    }
    
    // Clipboard (Cut)
    li.classList.remove('opacity-50');
    if (appState.clipboard) {
       const items = Array.isArray(appState.clipboard) ? appState.clipboard : [appState.clipboard];
       const clipItem = items.find(i => 
         i.name === itemName &&
         i.action === 'cut' &&
         i.root === appState.currentRoot && 
         i.subpath === getCurrentPathString()
       );
       if (clipItem) {
         li.classList.add('opacity-50');
       }
    }
  });
  
  updateBatchActionBar();
}

/**
 * Shows/hides the batch action bar based on selection.
 */
function updateBatchActionBar() {
  const count = appState.selection.size;
  if (count > 0) {
    dom.headerActions.classList.add('hidden');
    dom.batchActionBar.classList.remove('hidden');
    dom.batchActionBar.classList.add('flex');
    dom.selectionCount.textContent = `${count} item(s) selected`;
  } else {
    dom.headerActions.classList.remove('hidden');
    dom.batchActionBar.classList.add('hidden');
    dom.batchActionBar.classList.remove('flex');
  }
  dom.pasteBtn.disabled = !appState.clipboard;
}

// --- API Functions ---

/**
 * Fetches the list of root folders from the server.
 */
async function fetchRoots() {
  try {
    setLoading(true);
    const response = await fetch('/api/roots');
    if (!response.ok) throw new Error('Failed to fetch roots');
    const roots = await response.json();
    renderRoots(roots);
    setFolderActionButtonsDisabled(true); // Disable until a root is selected
  } catch (error) {
    console.error('Error fetching roots:', error);
    dom.rootFolderList.innerHTML = `<li class="p-3 text-sm text-red-500">Error loading folders.</li>`;
  } finally {
    setLoading(false);
  }
}

/**
 * Fetches and renders the contents of the current path.
 */
async function browseCurrentPath() {
  if (!appState.currentRoot) return;
  
  resetUIState();
  const pathString = getCurrentPathString();
  setLoading(true);
  
  try {
    const response = await fetch(`/api/browse?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(pathString)}`);
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to browse directory');
    }
    const files = await response.json();
    appState.fileListCache = files; // Cache for shift-click
    
    renderBreadcrumbs();
    renderFileList(files);
    setFolderActionButtonsDisabled(false);
    
  } catch (error) {
    console.error('Error browsing path:', error);
    showToast(error.message, 'error');
    // If browsing fails, go up one level
    if(appState.currentPath.length > 0) {
      appState.currentPath.pop();
      await browseCurrentPath();
    }
  } finally {
    setLoading(false);
  }
}

/**
 * Handles the file upload form submission (via modal or drag/drop).
 * @param {FileList} files - The files to upload.
 */
async function handleUpload(files) {
  if (!files || files.length === 0) {
    showToast("No files selected for upload.", "error");
    return;
  }
  
  dom.uploadModal.classList.add('hidden');
  dom.uploadProgressModal.classList.remove('hidden');
  
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  try {
    const url = `/api/upload?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(getCurrentPathString())}`;
    
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        dom.uploadProgressBar.style.width = `${percent}%`;
        dom.uploadProgressText.textContent = `Uploading ${files.length} file(s)... ${percent}%`;
      }
    };

    xhr.onload = async () => {
      dom.uploadProgressModal.classList.add('hidden');
      if (xhr.status >= 200 && xhr.status < 300) {
        showToast('Files uploaded successfully!', 'success');
        dom.uploadForm.reset();
        await browseCurrentPath(); // Refresh file list
      } else {
        const err = JSON.parse(xhr.responseText);
        throw new Error(err.error || 'Upload failed');
      }
    };

    xhr.onerror = () => {
      dom.uploadProgressModal.classList.add('hidden');
      throw new Error('Upload failed (network error).');
    };

    xhr.send(formData);
    
  } catch (error) {
    console.error('Upload error:', error);
    showToast(error.message, 'error');
    dom.uploadProgressModal.classList.add('hidden');
  }
}

/**
 * Handles the create folder form submission.
 */
async function handleCreateFolder(event) {
  event.preventDefault();
  const folderName = dom.folderNameInput.value.trim();
  if (!folderName) {
    showToast("Please enter a folder name.", "error");
    return;
  }

  setLoading(true);
  dom.createFolderModal.classList.add('hidden');

  try {
    const response = await fetch('/api/create-folder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        root: appState.currentRoot,
        subpath: getCurrentPathString(),
        name: folderName
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to create folder');
    }

    showToast('Folder created successfully!', 'success');
    dom.createFolderForm.reset();
    await browseCurrentPath(); // Refresh file list
  } catch (error) {
    console.error('Create folder error:', error);
    showToast(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

/**
 * Renames a file or folder inline.
 * @param {string} oldName - The current name of the item.
 * @param {string} newName - The new name from the input.
 * @param {HTMLInputElement} inputEl - The input element.
 */
async function handleRename(oldName, newName, inputEl) {
  if (!newName || newName === oldName) {
    // Cancel rename
    const textEl = inputEl.previousElementSibling;
    textEl.classList.remove('hidden');
    inputEl.classList.add('hidden');
    return;
  }
  
  setLoading(true);

  try {
    const response = await fetch('/api/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        root: appState.currentRoot,
        subpath: getCurrentPathString(),
        oldName: oldName,
        newName: newName
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to rename');
    }
    
    showToast(`Renamed "${oldName}" to "${newName}"`, 'success');
    await browseCurrentPath(); // Refresh list
  } catch (error) {
    console.error('Rename error:', error);
    showToast(error.message, 'error');
    // Restore old text on error
    const textEl = inputEl.previousElementSibling;
    textEl.textContent = oldName;
    textEl.classList.remove('hidden');
    inputEl.classList.add('hidden');
  } finally {
    setLoading(false);
  }
}

/**
 * Deletes selected items (from batch action).
 */
async function handleBatchDelete() {
  const items = getSelectedItemsData();
  if (items.length === 0) return;
  
  if (!confirm(`Are you sure you want to delete ${items.length} item(s)? This cannot be undone.`)) {
    return;
  }
  
  setLoading(true);
  
  try {
    const response = await fetch('/api/batch-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        root: appState.currentRoot,
        items: items
      })
    });
    
    const result = await response.json();
    
    if (!response.ok || result.errors.length > 0) {
      throw new Error(result.errors.join(', ') || 'Failed to delete items');
    }
    
    showToast(result.message, 'success');
    await browseCurrentPath(); // Refresh
  } catch (error) {
    console.error('Batch delete error:', error);
    showToast(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

/**
 * Triggers a download of selected items as a zip.
 */
async function handleBatchDownload() {
  const items = getSelectedItemsData();
  if (items.length === 0) return;
  
  showToast("Preparing your download... This may take a moment.", "success");
  
  try {
    const response = await fetch('/api/download-zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        root: appState.currentRoot,
        items: items
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to create zip');
    }
    
    // Trigger browser download
    const blob = await response.blob();
    const zipName = items.length === 1 ? `${items[0].name}.zip` : `${appState.currentRoot}_Archive.zip`;
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    
  } catch (error) {
    console.error('Batch download error:', error);
    showToast(error.message, 'error');
  }
}

/**
 * Copies selected items to the clipboard state.
 */
function handleBatchCopy() {
  const items = getSelectedItemsData();
  if (items.length === 0) return;
  
  appState.clipboard = items.map(item => ({
    action: 'copy',
    root: appState.currentRoot,
    ...item
  }));
  
  showToast(`Copied ${items.length} item(s) to clipboard.`, 'success');
  updateFileUIVisuals();
}

/**
 * "Cuts" selected items to the clipboard state.
 */
function handleBatchCut() {
  const items = getSelectedItemsData();
  if (items.length === 0) return;
  
  appState.clipboard = items.map(item => ({
    action: 'cut',
    root: appState.currentRoot,
    ...item
  }));
  
  showToast(`Cut ${items.length} item(s). Navigate and paste.`, 'success');
  updateFileUIVisuals();
}

/**
 * Pastes the item(s) from the clipboard state to the current directory.
 */
async function handlePaste() {
  if (!appState.clipboard) return;

  setLoading(true);

  try {
    const response = await fetch('/api/paste', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clipboard: appState.clipboard,
        destination: {
          root: appState.currentRoot,
          subpath: getCurrentPathString()
        }
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to paste');
    }
    
    const result = await response.json();
    showToast(result.message, 'success');
    
    // Clear clipboard only if it wasn't a "copy" action
    const items = Array.isArray(appState.clipboard) ? appState.clipboard : [appState.clipboard];
    if (items[0].action === 'cut') {
      appState.clipboard = null;
    }
    
    await browseCurrentPath(); // This will reset selection and update visuals
    
  } catch (error) {
    console.error('Paste error:', error);
    showToast(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

/**
 * Triggers a download for a single file.
 * @param {string} itemName
 */
function handleDownload(itemName) {
  const itemPath = [...appState.currentPath, itemName].join('/');
  let url = `/api/download-file?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(itemPath)}`;
  window.location.href = url; // Direct link triggers browser download
}

/**
 * Fetches and displays item properties.
 * @param {string} itemName
 */
async function handleProperties(itemName) {
  const item = getItemDataByName(itemName);
  if (!item) return;
  
  setLoading(true);
  
  try {
    const itemPath = [...appState.currentPath, item.name].join('/');
    const response = await fetch(`/api/properties?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(itemPath)}`);
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Failed to get properties');
    }
    
    const data = await response.json();
    
    document.getElementById('prop-name').textContent = data.name;
    document.getElementById('prop-type').textContent = data.isDirectory ? 'Folder' : 'File';
    document.getElementById('prop-path').textContent = `/${data.path}`;
    document.getElementById('prop-modified').textContent = new Date(data.mtime).toLocaleString();
    document.getElementById('prop-created').textContent = new Date(data.birthtime).toLocaleString();
    
    if (data.isDirectory) {
      document.getElementById('prop-size-row').classList.add('hidden');
      document.getElementById('prop-items-row').classList.remove('hidden');
      document.getElementById('prop-items').textContent = `${data.itemCount} items`;
    } else {
      document.getElementById('prop-size-row').classList.remove('hidden');
      document.getElementById('prop-items-row').classList.add('hidden');
      document.getElementById('prop-size').textContent = formatBytes(data.size);
    }
    
    dom.propertiesModal.classList.remove('hidden');
    
  } catch (error) {
    console.error('Properties error:', error);
    showToast(error.message, 'error');
  } finally {
    setLoading(false);
  }
}

/**
 * Opens the preview modal for a file.
 * UPDATED: Support for MKV and other video formats via inline serving.
 * @param {string} itemName
 */
async function handlePreview(itemName) {
  const item = getItemDataByName(itemName);
  if (!item || item.isDirectory) return;
  
  const itemPath = [...appState.currentPath, item.name].join('/');
  // Base URL for download/src
  const baseUrl = `/api/download-file?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(itemPath)}`;
  // URL specifically for previewing (streaming)
  const previewUrl = `${baseUrl}&preview=true`;
  
  const ext = item.name.split('.').pop().toLowerCase();
  
  dom.previewTitle.textContent = item.name;
  dom.previewDownloadBtn.href = baseUrl; // Download button stays as attachment
  dom.previewContent.innerHTML = '<div class="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>'; // Loading spinner
  dom.previewModal.classList.remove('hidden');
  
  try {
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext)) {
      dom.previewContent.innerHTML = `<img src="${previewUrl}" alt="${item.name}" class="max-w-full max-h-full object-contain">`;
    } 
    // --- Video Support ---
    else if (['mkv', 'mp4', 'webm', 'ogg', 'mov'].includes(ext)) {
      dom.previewContent.innerHTML = `
        <video controls autoplay class="max-w-full max-h-full outline-none bg-black">
          <source src="${previewUrl}" type="video/${ext === 'mkv' ? 'x-matroska' : ext}">
          Your browser does not support the video tag.
        </video>
      `;
    }
    // --------------------------
    else if (ext === 'pdf') {
      dom.previewContent.innerHTML = `<iframe src="${previewUrl}" class="w-full h-full border-0"></iframe>`;
    }
    else if (['txt', 'md', 'js', 'css', 'html', 'json', 'log', 'xml', 'csv', 'py', 'java', 'c', 'cpp', 'sh', 'env', 'yml'].includes(ext)) {
      const response = await fetch(`/api/get-content?root=${encodeURIComponent(appState.currentRoot)}&subpath=${encodeURIComponent(itemPath)}`);
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Failed to load content');
      }
      const data = await response.json();
      dom.previewContent.innerHTML = `<pre class="text-sm p-4 bg-gray-900 text-white rounded-md overflow-auto h-full">${escapeHTML(data.content)}</pre>`;
    }
    else {
      dom.previewContent.innerHTML = `
        <div class="text-center text-gray-500">
          <i data-lucide="file-question" class="w-16 h-16 mx-auto text-gray-400"></i>
          <p class="mt-2">No preview available for "${item.name}".</p>
          <a href="${baseUrl}" download class="mt-4 inline-flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg shadow-sm text-sm font-medium hover:bg-blue-700">
            <i data-lucide="download" class="w-4 h-4"></i>
            <span>Download</span>
          </a>
        </div>
      `;
      renderIcons();
    }
  } catch (error) {
     dom.previewContent.innerHTML = `<div class="text-center text-red-500 p-4"><p>${error.message}</p></div>`;
  }
}

// --- Render Functions ---

/**
 * Renders the list of root folders in the sidebar.
 * @param {string[]} roots
 */
function renderRoots(roots) {
  if (roots.length === 0) {
    dom.rootFolderList.innerHTML = `<li class="p-3 text-sm text-gray-500">No folders configured.</li>`;
    return;
  }
  
  dom.rootFolderList.innerHTML = roots.map(root => `
    <li>
      <button data-root-name="${root}" class="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-gray-700 rounded-md hover:bg-gray-100">
        <i data-lucide="hard-drive" class="w-5 h-5 text-gray-500"></i>
        <span class="flex-1 text-left truncate">${root}</span>
      </button>
    </li>
  `).join('');
  renderIcons();
}

/**
 * Renders the breadcrumb navigation bar.
 */
function renderBreadcrumbs() {
  let path = '';
  const rootCrumb = `
    <button data-path-index="-1" class="flex items-center gap-2 font-medium text-blue-600 hover:text-blue-800 flex-shrink-0">
      <i data-lucide="hard-drive" class="w-4 h-4"></i>
      <span>${appState.currentRoot}</span>
    </button>
  `;
  
  const pathCrumbs = appState.currentPath.map((segment, index) => {
    return `
      <i data-lucide="chevron-right" class="w-4 h-4 text-gray-400 flex-shrink-0"></i>
      <button data-path-index="${index}" class="font-medium text-blue-600 hover:text-blue-800 truncate">
        ${segment}
      </button>
    `;
  }).join('');
  
  dom.breadcrumbNav.innerHTML = `<div class="flex items-center gap-2 min-w-0">${rootCrumb}${pathCrumbs}</div>`;
  renderIcons();
}

/**
 * Renders the list of files and folders.
 * @param {Array<{name: string, isDirectory: boolean}>} files
 */
function renderFileList(files) {
  dom.fileListPlaceholder.classList.toggle('hidden', files.length > 0);
  
  if (files.length === 0) {
    dom.fileList.innerHTML = `
      <li class="text-center text-gray-500 pt-16">
        <i data-lucide="folder" class="w-16 h-16 mx-auto text-gray-300"></i>
        <p class="mt-2">This folder is empty.</p>
      </li>
    `;
    renderIcons();
    return;
  }
  
  dom.fileList.innerHTML = files.map((file, index) => `
    <li data-item-name="${file.name}" data-is-directory="${file.isDirectory}" data-index="${index}" 
        class="flex items-center bg-white p-2.5 rounded-lg shadow-sm border border-gray-200 transition-all cursor-pointer">
      
      <input type="checkbox" data-name="${file.name}" class="item-checkbox mx-2 h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500">
      
      <div class="flex-1 flex items-center gap-3 min-w-0" data-action="open">
        ${file.isDirectory
          ? `<i data-lucide="folder" class="w-5 h-5 text-blue-500 flex-shrink-0"></i>`
          : `<i data-lucide="file" class="w-5 h-5 text-gray-500 flex-shrink-0"></i>`
        }
        <div class="flex-1 min-w-0">
          <span class="item-name-text text-sm font-medium text-gray-800 truncate block">${file.name}</span>
          <input type="text" class="item-name-input hidden w-full text-sm border border-blue-500 rounded px-1 py-0" value="${file.name}">
        </div>
      </div>
      
      <div class="flex-shrink-0 ml-4">
         <button data-action="menu" data-name="${file.name}" class="p-1.5 text-gray-400 rounded-md hover:bg-gray-100 hover:text-gray-600">
           <i data-lucide="more-vertical" class="w-4 h-4"></i>
         </button>
      </div>
    </li>
  `).join('');
  renderIcons();
}

// --- Event Listeners ---

/**
 * Handles clicks within the sidebar.
 */
function onSidebarClick(event) {
  if (appState.isLoading) return;
  const target = event.target.closest('button[data-root-name]');
  if (target) {
    dom.rootFolderList.querySelectorAll('button').forEach(btn => btn.classList.remove('bg-blue-50', 'text-blue-700'));
    target.classList.add('bg-blue-50', 'text-blue-700');
    appState.currentRoot = target.dataset.rootName;
    appState.currentPath = [];
    browseCurrentPath();
  }
}

/**
 * Toggles selection for a single item.
 * @param {string} itemName
 * @param {boolean} isDirectory
 * @param {number} index
 * @param {MouseEvent} event
 */
function toggleSelection(itemName, isDirectory, index, event) {
  const { ctrlKey, metaKey, shiftKey } = event;
  
  // Auto-enable select mode if user is interacting with selection
  if (!appState.isSelectMode) {
    toggleSelectMode(true); // Force on
  }
  
  if (shiftKey && appState.lastClickedIndex !== -1) {
    // Shift-click
    const start = Math.min(index, appState.lastClickedIndex);
    const end = Math.max(index, appState.lastClickedIndex);
    
    if (!ctrlKey && !metaKey) {
      appState.selection.clear();
    }
    
    for (let i = start; i <= end; i++) {
      appState.selection.add(appState.fileListCache[i].name);
    }
  } else if (ctrlKey || metaKey) {
    // Ctrl/Cmd-click
    if (appState.selection.has(itemName)) {
      appState.selection.delete(itemName);
    } else {
      appState.selection.add(itemName);
    }
  } else {
    // Simple click
    appState.selection.clear();
    appState.selection.add(itemName);
  }
  
  appState.lastClickedIndex = index;
  updateFileUIVisuals();
}

/**
 * Handles clicks within the file list area.
 */
function onFileListClick(event) {
  if (appState.isLoading) return;
  
  const li = event.target.closest('li[data-item-name]');
  if (!li) {
    // Clicked on empty space, clear selection
    if (appState.isSelectMode) {
      toggleSelectMode(); // Turn off select mode
    } else {
      appState.selection.clear();
      appState.lastClickedIndex = -1;
      updateFileUIVisuals();
    }
    return;
  }
  
  const itemName = li.dataset.itemName;
  const isDirectory = li.dataset.isDirectory === 'true';
  const index = parseInt(li.dataset.index, 10);
  const actionTarget = event.target.closest('[data-action]');
  
  if (event.target.type === 'checkbox') {
    // Clicked on checkbox
    toggleSelection(itemName, isDirectory, index, event);
    return;
  }
  
  if (actionTarget) {
    const action = actionTarget.dataset.action;
    if (action === 'open') {
      // Clicked on the file/folder name area
      if (appState.isSelectMode) {
        // If in select mode, a click on the name area is a selection toggle
        toggleSelection(itemName, isDirectory, index, event);
      } else {
        // Normal open action
        if (isDirectory) {
          appState.currentPath.push(itemName);
          browseCurrentPath();
        } else {
          handlePreview(itemName);
        }
      }
    }
    if (action === 'menu') {
      // Clicked on "more" button
      showContextMenu(event, li);
    }
  } else {
    // Clicked on the li padding
    toggleSelection(itemName, isDirectory, index, event);
  }
}

/**
 * Handles double-clicks on list items.
 */
function onFileListDblClick(event) {
  if (appState.isLoading) return;
  const li = event.target.closest('li[data-item-name]');
  if (!li) return;
  
  // Double click should not be affected by select mode
  const itemName = li.dataset.itemName;
  const isDirectory = li.dataset.isDirectory === 'true';
  
  if (isDirectory) {
    appState.currentPath.push(itemName);
    browseCurrentPath();
  } else {
    handlePreview(itemName);
  }
}

/**
 * Handles clicks on the breadcrumb navigation.
 */
function onBreadcrumbClick(event) {
  if (appState.isLoading) return;
  const target = event.target.closest('button[data-path-index]');
  if (target) {
    const index = parseInt(target.dataset.pathIndex, 10);
    appState.currentPath = appState.currentPath.slice(0, index + 1);
    browseCurrentPath();
  }
}

// --- Context Menu ---

function showContextMenu(event, target) {
  event.preventDefault();
  event.stopPropagation();
  
  let items = [];
  let targetName = null;
  let targetIsDirectory = false;
  
  if (target && target.matches('li[data-item-name]')) {
    // Clicked on an item
    targetName = target.dataset.itemName;
    targetIsDirectory = target.dataset.isDirectory === 'true';
    
    // If item isn't selected, select it exclusively
    if (!appState.selection.has(targetName)) {
      appState.selection.clear();
      appState.selection.add(targetName);
      appState.lastClickedIndex = parseInt(target.dataset.index, 10);
      if (!appState.isSelectMode) toggleSelectMode(true); // Turn on select mode
      updateFileUIVisuals();
    }
    
    // Build context menu for item(s)
    const selectionCount = appState.selection.size;
    
    if (selectionCount > 1) {
      // Batch context menu
      items = [
        { label: 'Copy', icon: 'copy', action: handleBatchCopy },
        { label: 'Cut', icon: 'scissors', action: handleBatchCut },
        { separator: true },
        { label: 'Zip & Download', icon: 'archive', action: handleBatchDownload },
        { separator: true },
        { label: `Delete ${selectionCount} items`, icon: 'trash-2', action: handleBatchDelete, danger: true },
      ];
    } else {
      // Single item context menu
      // *** BUG FIX HERE ***
      // Changed 'isDirectory' to 'targetIsDirectory'
      items = [
        { label: 'Open', icon: 'folder-open', action: () => targetIsDirectory ? (appState.currentPath.push(targetName), browseCurrentPath()) : handlePreview(targetName) },
        { label: 'Preview', icon: 'eye', action: () => handlePreview(targetName), disabled: targetIsDirectory },
        { separator: true },
        { label: 'Copy', icon: 'copy', action: handleBatchCopy },
        { label: 'Cut', icon: 'scissors', action: handleBatchCut },
        { label: 'Paste', icon: 'clipboard-paste', action: handlePaste, disabled: !appState.clipboard },
        { separator: true },
        { label: 'Rename', icon: 'edit', action: () => startRename(target) },
        { label: 'Zip & Download', icon: 'archive', action: handleBatchDownload },
        { label: 'Get Info', icon: 'info', action: () => handleProperties(targetName) },
        { separator: true },
        { label: 'Delete', icon: 'trash-2', action: handleBatchDelete, danger: true },
      ];
    }
    
  } else {
    // Clicked on empty space
    items = [
      { label: 'Paste', icon: 'clipboard-paste', action: handlePaste, disabled: !appState.clipboard },
      { separator: true },
      { label: 'Create New Folder', icon: 'folder-plus', action: () => dom.createFolderModal.classList.remove('hidden') },
      { label: 'Upload Files', icon: 'upload', action: () => dom.uploadModal.classList.remove('hidden') },
      { separator: true },
      { label: 'Refresh', icon: 'refresh-cw', action: browseCurrentPath },
    ];
  }
  
  renderContextMenu(items, event.clientX, event.clientY);
}

function renderContextMenu(items, x, y) {
  dom.contextMenu.innerHTML = items.map((item, index) => { // Added index
    if (item.separator) {
      return `<div class="separator"></div>`;
    }
    return `
      <button class="${item.danger ? 'danger' : ''}" ${item.disabled ? 'disabled' : ''} data-action-index="${index}">
        <i data-lucide="${item.icon}" class="w-4 h-4"></i>
        <span>${item.label}</span>
      </button>
    `;
  }).join('');
  
  dom.contextMenu.querySelectorAll('button[data-action-index]').forEach(btn => {
    const index = parseInt(btn.dataset.actionIndex, 10);
    const item = items[index]; // 'items' is in scope
    
    if (item && item.action && !item.disabled) {
      btn.addEventListener('click', () => {
        item.action();
        hideContextMenu();
      });
    }
  });
  
  dom.contextMenu.classList.remove('hidden');
  renderIcons();
  
  // Position menu
  const menuWidth = dom.contextMenu.offsetWidth;
  const menuHeight = dom.contextMenu.offsetHeight;
  const { innerWidth, innerHeight } = window;
  
  dom.contextMenu.style.left = (x + menuWidth > innerWidth) ? `${innerWidth - menuWidth - 5}px` : `${x}px`;
  dom.contextMenu.style.top = (y + menuHeight > innerHeight) ? `${innerHeight - menuHeight - 5}px` : `${y}px`;
}

function hideContextMenu() {
  dom.contextMenu.classList.add('hidden');
}

// --- Rename Logic ---
function startRename(li) {
  const textEl = li.querySelector('.item-name-text');
  const inputEl = li.querySelector('.item-name-input');
  const oldName = textEl.textContent;
  
  textEl.classList.add('hidden');
  inputEl.classList.remove('hidden');
  inputEl.value = oldName;
  inputEl.focus();
  inputEl.select();
  
  const onRenameSubmit = () => {
    const newName = inputEl.value.trim();
    handleRename(oldName, newName, inputEl);
    // Remove listeners
    inputEl.removeEventListener('blur', onRenameSubmit);
    inputEl.removeEventListener('keydown', onRenameKeydown);
  };
  
  const onRenameKeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onRenameSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      // Cancel rename
      textEl.classList.remove('hidden');
      inputEl.classList.add('hidden');
      // Remove listeners
      inputEl.removeEventListener('blur', onRenameSubmit);
      inputEl.removeEventListener('keydown', onRenameKeydown);
    }
  };
  
  inputEl.addEventListener('blur', onRenameSubmit);
  inputEl.addEventListener('keydown', onRenameKeydown);
}

// --- Modal Logic ---

function setupModalListeners() {
  // Upload Modal
  dom.showUploadBtn.addEventListener('click', () => dom.uploadModal.classList.remove('hidden'));
  dom.closeUploadModalBtn.addEventListener('click', () => dom.uploadModal.classList.add('hidden'));
  dom.cancelUploadBtn.addEventListener('click', () => dom.uploadModal.classList.add('hidden'));
  dom.uploadForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleUpload(dom.fileUploadInput.files);
  });

  // Create Folder Modal
  dom.showCreateFolderBtn.addEventListener('click', () => dom.createFolderModal.classList.remove('hidden'));
  dom.closeCreateFolderModalBtn.addEventListener('click', () => dom.createFolderModal.classList.add('hidden'));
  dom.cancelCreateFolderBtn.addEventListener('click', () => dom.createFolderModal.classList.add('hidden'));
  dom.createFolderForm.addEventListener('submit', handleCreateFolder);
  
  // Preview Modal
  dom.closePreviewModal.addEventListener('click', () => dom.previewModal.classList.add('hidden'));
  
  // Properties Modal
  dom.closePropertiesModal.addEventListener('click', () => dom.propertiesModal.classList.add('hidden'));
  
  // Toast close
  dom.toastClose.addEventListener('click', () => dom.toast.classList.add('hidden'));
  
  // Header Action Buttons
  dom.pasteBtn.addEventListener('click', handlePaste);
  dom.selectModeBtn.addEventListener('click', () => toggleSelectMode()); // Toggle select mode
  
  // Batch Action Buttons
  dom.batchCopyBtn.addEventListener('click', handleBatchCopy);
  dom.batchCutBtn.addEventListener('click', handleBatchCut);
  dom.batchDownloadBtn.addEventListener('click', handleBatchDownload);
  dom.batchDeleteBtn.addEventListener('click', handleBatchDelete);
  
  // Mobile Sidebar
  dom.menuToggleBtn.addEventListener('click', () => toggleSidebar());
  dom.sidebarOverlay.addEventListener('click', () => toggleSidebar(false));
}

// --- Drag & Drop ---

function setupDragAndDrop() {
  const dropZone = dom.fileListContainer;
  
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add('drag-over');
  });
  
  dropZone.addEventListener('dragleave', (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Add a delay so it doesn't flicker when dragging over children
    setTimeout(() => {
      dropZone.classList.remove('drag-over');
    }, 50);
  });
  
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove('drag-over');
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0 && appState.currentRoot) {
      handleUpload(files);
    }
      });
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  renderIcons(); // Initial icon render
  setupModalListeners();
  setupDragAndDrop();
  
  // Add sidebar click listener (for mobile close)
  dom.rootFolderList.addEventListener('click', (event) => {
    onSidebarClick(event); // Call the original handler
    if (window.innerWidth < 768) { // If on mobile
      toggleSidebar(false); // Close sidebar after selection
    }
  });
  
  dom.fileList.addEventListener('click', onFileListClick);
  dom.fileList.addEventListener('dblclick', onFileListDblClick);
  dom.breadcrumbNav.addEventListener('click', onBreadcrumbClick);
  
  // Global listeners
  dom.fileListContainer.addEventListener('contextmenu', (e) => {
    const target = e.target.closest('li[data-item-name]');
    showContextMenu(e, target);
  });
  document.addEventListener('click', (e) => {
    if (!dom.contextMenu.contains(e.target)) {
      hideContextMenu();
    }
  });
  
  dom.pasteBtn.disabled = true;
  setFolderActionButtonsDisabled(true);
  fetchRoots();
});