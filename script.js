// Main App State
const appState = {
    videoBlob: null,
    videoUrl: null,
    overlays: [],
    selectedElement: null,
    selectedElementType: null,
    currentFont: "Arial, sans-serif",
    isFullscreen: false,
    isPlaying: false,
    editingTextId: null, // Track which text is being edited
    panelState: {
        pinned: false,
        position: { x: 20, y: 100 }
    },
    lastGestureState: {
        isPinching: false,
        initialDistance: 0,
        initialScale: 1,
        initialRotation: 0,
        initialAngle: 0
    }
};

// IndexedDB setup
const DB_NAME = 'ShadowVideoEditorDB';
const DB_VERSION = 3; // Increased version for panel state
const STORE_NAME = 'projectState';
const PANEL_STORE_NAME = 'panelState';
const FONT_STORE_NAME = 'customFonts';

let db = null;

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
    initApp();
});

async function initApp() {
    // Initialize IndexedDB
    await initIndexedDB();
    
    // Load saved state from IndexedDB
    await loadStateFromDB();
    
    // Load panel state
    await loadPanelState();
    
    // Setup event listeners
    setupEventListeners();
        // Load saved fonts
    await loadSavedFonts();

    
    // Initialize touch event handlers
    initTouchHandlers();
    
    // Initialize draggable panel
    initDraggablePanel();
}

// Initialize IndexedDB
function initIndexedDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        
        request.onerror = (event) => {
            console.error('IndexedDB error:', event.target.error);
            reject(event.target.error);
        };
        
        request.onsuccess = (event) => {
            db = event.target.result;
            console.log('IndexedDB initialized');
            resolve();
        };
        
        request.onupgradeneeded = (event) => {
            db = event.target.result;
            const oldVersion = event.oldVersion;
            
            // Create or upgrade object stores
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                console.log('Object store created');
            }
            
            // Create panel state store in version 3
                        if (oldVersion < 3) {
                if (!db.objectStoreNames.contains(PANEL_STORE_NAME)) {
                    db.createObjectStore(PANEL_STORE_NAME, { keyPath: 'id' });
                }
            }
            if (!db.objectStoreNames.contains(FONT_STORE_NAME)) {
                db.createObjectStore(FONT_STORE_NAME, { keyPath: 'name' });
                console.log('Font store created');
            }
        };
    });
}

// Save panel state to IndexedDB
async function savePanelState() {
    if (!db) return;
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([PANEL_STORE_NAME], 'readwrite');
        const store = transaction.objectStore(PANEL_STORE_NAME);
        
        const panelData = {
            id: 'panelState',
            pinned: appState.panelState.pinned,
            position: appState.panelState.position,
            timestamp: Date.now()
        };
        
        const request = store.put(panelData);
        
        request.onsuccess = () => {
            console.log('Panel state saved to IndexedDB');
            resolve();
        };
        
        request.onerror = (event) => {
            console.error('Error saving panel state:', event.target.error);
            reject(event.target.error);
        };
    });
}

// Load panel state from IndexedDB
async function loadPanelState() {
    if (!db) return;
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([PANEL_STORE_NAME], 'readonly');
        const store = transaction.objectStore(PANEL_STORE_NAME);
        const request = store.get('panelState');
        
        request.onsuccess = (event) => {
            const savedPanelState = event.target.result;
            
            if (savedPanelState) {
                console.log('Loaded panel state from IndexedDB');
                appState.panelState.pinned = savedPanelState.pinned || false;
                appState.panelState.position = savedPanelState.position || { x: 20, y: 100 };
                
                // Apply saved position to panel
                const panel = document.getElementById('overlayControlPanel');
                if (panel) {
                    panel.style.left = `${appState.panelState.position.x}px`;
                    panel.style.top = `${appState.panelState.position.y}px`;
                    
                    // Update pin button state
                    const pinBtn = document.getElementById('pinPanelBtn');
                    if (pinBtn) {
                        if (appState.panelState.pinned) {
                            pinBtn.classList.add('pinned');
                            pinBtn.innerHTML = '<i class="fas fa-thumbtack"></i>';
                            panel.classList.add('pinned');
                        } else {
                            pinBtn.classList.remove('pinned');
                            pinBtn.innerHTML = '<i class="fas fa-thumbtack"></i>';
                            panel.classList.remove('pinned');
                        }
                    }
                }
            }
            resolve();
        };
        
        request.onerror = (event) => {
            console.error('Error loading panel state:', event.target.error);
            reject(event.target.error);
        };
    });
}

// Save state to IndexedDB
async function saveStateToDB() {
    if (!db) return;
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        
        // Prepare state data
        const stateData = {
            id: 'currentProject',
            videoBlob: appState.videoBlob,
            overlays: appState.overlays,
            currentFont: appState.currentFont,
            timestamp: Date.now()
        };
        
        const request = store.put(stateData);
        
        request.onsuccess = () => {
            console.log('State saved to IndexedDB');
            resolve();
        };
        
        request.onerror = (event) => {
            console.error('Error saving state:', event.target.error);
            reject(event.target.error);
        };
    });
}

// Load state from IndexedDB
async function loadStateFromDB() {
    if (!db) return;
    
    return new Promise((resolve, reject) => {
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get('currentProject');
        
        request.onsuccess = (event) => {
            const savedState = event.target.result;
            
            if (savedState) {
                console.log('Loaded state from IndexedDB');
                
                // Migrate old data if needed (add rotation field to image overlays)
                if (savedState.overlays) {
                    savedState.overlays.forEach(overlay => {
                        if (overlay.type === 'image' && overlay.rotation === undefined) {
                            overlay.rotation = 0; // Add rotation field if missing
                        }
                        if (overlay.type === 'image' && overlay.scale === undefined) {
                            overlay.scale = { x: 1, y: 1 }; // Add scale field if missing
                        }
                    });
                }
                
                // Restore video if exists
                if (savedState.videoBlob) {
                    appState.videoBlob = savedState.videoBlob;
                    const videoUrl = URL.createObjectURL(savedState.videoBlob);
                    appState.videoUrl = videoUrl;
                    
                    const videoPlayer = document.getElementById('videoPlayer');
                    videoPlayer.src = videoUrl;
                    
                    // Wait for video to load before restoring overlays
                    videoPlayer.onloadeddata = () => {
                        // Restore overlays
                        if (savedState.overlays && savedState.overlays.length > 0) {
                            appState.overlays = savedState.overlays;
                            restoreOverlays();
                        }
                        
                        // Restore font
                        if (savedState.currentFont) {
                            appState.currentFont = savedState.currentFont;
                        }
                        
                        resolve();
                    };
                } else {
                    resolve();
                }
            } else {
                resolve();
            }
        };
        
        request.onerror = (event) => {
            console.error('Error loading state:', event.target.error);
            reject(event.target.error);
        };
    });
}

// Restore overlays from saved state
function restoreOverlays() {
    const overlayContainer = document.getElementById('overlayContainer');
    overlayContainer.innerHTML = '';
    
    appState.overlays.forEach(overlay => {
        if (overlay.type === 'text') {
            createTextOverlay(overlay.content, overlay.styles, overlay.position, overlay.id, true);
        } else if (overlay.type === 'image') {
            createImageOverlay(
                overlay.src, 
                overlay.position, 
                overlay.scale || { x: 1, y: 1 }, 
                overlay.rotation || 0, 
                overlay.id, 
                true
            );
        }
    });
}

// Setup event listeners
function setupEventListeners() {
    // Toolbar buttons
    document.getElementById('importBtn').addEventListener('click', handleImportVideo);
    document.getElementById('textBtn').addEventListener('click', handleAddText);
    document.getElementById('styleBtn').addEventListener('click', handleStyleButton);
    document.getElementById('overlayBtn').addEventListener('click', handleAddOverlay);
    document.getElementById('fontBtn').addEventListener('click', handleFontButton);
    document.getElementById('exportBtn').addEventListener('click', handleExport);
        document.getElementById('importFontBtn').addEventListener('click', () => document.getElementById('fontInput').click());
    document.getElementById('fontInput').addEventListener('change', handleFontImport);

    
    // Video controls
    document.getElementById('playPauseBtn').addEventListener('click', togglePlayPause);
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
    
    // Style panel controls
    document.getElementById('closeStylePanel').addEventListener('click', closeStylePanel);
    document.getElementById('applyStyles').addEventListener('click', applyStyles);
    document.getElementById('editTextBtn').addEventListener('click', handleEditTextButton);
    
    // Font panel controls
    document.getElementById('closeFontPanel').addEventListener('click', closeFontPanel);
    
    // Overlay control panel
    document.getElementById('closeOverlayControlPanel').addEventListener('click', closeOverlayControlPanel);
    document.getElementById('deleteOverlayBtn').addEventListener('click', deleteSelectedOverlay);
    document.getElementById('pinPanelBtn').addEventListener('click', togglePanelPin);
    
    // Rotation controls
    document.getElementById('rotateLeftBtn').addEventListener('click', () => rotateSelectedOverlay(-45));
    document.getElementById('rotateRightBtn').addEventListener('click', () => rotateSelectedOverlay(45));
    document.getElementById('rotateResetBtn').addEventListener('click', () => rotateSelectedOverlay(0, true));
    document.getElementById('rotationSlider').addEventListener('input', function() {
        const rotation = parseInt(this.value);
        document.getElementById('rotationValue').textContent = rotation;
        rotateSelectedOverlay(rotation, false, true);
    });
    
    // Scale controls
    document.getElementById('scaleDownBtn').addEventListener('click', () => scaleSelectedOverlay(-0.25));
    document.getElementById('scaleUpBtn').addEventListener('click', () => scaleSelectedOverlay(0.25));
    document.getElementById('scaleResetBtn').addEventListener('click', () => scaleSelectedOverlay(0, true));
    document.getElementById('scaleSlider').addEventListener('input', function() {
        const scale = parseInt(this.value) / 100;
        document.getElementById('scaleValue').textContent = this.value;
        scaleSelectedOverlay(scale, false, true);
    });
    
    // Text modal controls
    document.getElementById('closeTextModal').addEventListener('click', closeTextModal);
    document.getElementById('cancelTextBtn').addEventListener('click', closeTextModal);
    document.getElementById('addTextConfirmBtn').addEventListener('click', handleAddTextConfirm);
    
    // Export modal controls
    document.getElementById('closeExportModal').addEventListener('click', closeExportModal);
    document.getElementById('cancelExport').addEventListener('click', closeExportModal);
    document.getElementById('downloadExport').addEventListener('click', downloadExportedVideo);
    
    // File inputs
    document.getElementById('videoInput').addEventListener('change', handleVideoSelected);
    document.getElementById('imageInput').addEventListener('change', handleImageSelected);
    
    // Font options
    document.querySelectorAll('.font-option').forEach(option => {
        option.addEventListener('click', function() {
            const font = this.getAttribute('data-font');
            changeFontFamily(font);
        });
    });
    
    // Text input character counter
    document.getElementById('textInput').addEventListener('input', function() {
        const charCount = this.value.length;
        document.getElementById('charCount').textContent = charCount;
    });
    
    // Video player events
    const videoPlayer = document.getElementById('videoPlayer');
    videoPlayer.addEventListener('play', () => {
        appState.isPlaying = true;
        updatePlayPauseButton();
    });
    
    videoPlayer.addEventListener('pause', () => {
        appState.isPlaying = false;
        updatePlayPauseButton();
    });
    
    // Fullscreen change event
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    
    // Save state periodically and on beforeunload
    setInterval(saveStateToDB, 30000); // Save every 30 seconds
    setInterval(savePanelState, 10000); // Save panel state every 10 seconds
    window.addEventListener('beforeunload', function() {
        saveStateToDB();
        savePanelState();
    });
}

// Initialize draggable panel
function initDraggablePanel() {
    const panel = document.getElementById('overlayControlPanel');
    const header = panel.querySelector('.draggable-header');
    
    let isDragging = false;
    let startX, startY;
    let initialLeft, initialTop;
    
    // Touch events for mobile
    header.addEventListener('touchstart', function(e) {
        if (appState.panelState.pinned) return; // Don't drag if pinned
        
        e.preventDefault();
        e.stopPropagation();
        
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        
        // Get current position
        initialLeft = parseInt(panel.style.left) || appState.panelState.position.x;
        initialTop = parseInt(panel.style.top) || appState.panelState.position.y;
        
        isDragging = true;
        panel.classList.add('dragging');
        
        // Add move and end listeners
        document.addEventListener('touchmove', onTouchMove);
        document.addEventListener('touchend', onTouchEnd);
    });
    
    function onTouchMove(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const touch = e.touches[0];
        const deltaX = touch.clientX - startX;
        const deltaY = touch.clientY - startY;
        
        // Calculate new position
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        // Apply new position with hardware acceleration
        panel.style.left = `${newLeft}px`;
        panel.style.top = `${newTop}px`;
        panel.style.transform = `translate3d(0, 0, 0)`;
    }
    
    function onTouchEnd(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const touch = e.changedTouches[0];
        const deltaX = touch.clientX - startX;
        const deltaY = touch.clientY - startY;
        
        // Calculate final position
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        // Update position
        panel.style.left = `${newLeft}px`;
        panel.style.top = `${newTop}px`;
        panel.style.transform = `translate3d(0, 0, 0)`;
        
        // Save new position
        appState.panelState.position = { x: newLeft, y: newTop };
        savePanelState();
        
        isDragging = false;
        panel.classList.remove('dragging');
        
        // Remove event listeners
        document.removeEventListener('touchmove', onTouchMove);
        document.removeEventListener('touchend', onTouchEnd);
    }
    
    // Mouse events for desktop testing
    header.addEventListener('mousedown', function(e) {
        if (appState.panelState.pinned) return; // Don't drag if pinned
        
        e.preventDefault();
        e.stopPropagation();
        
        startX = e.clientX;
        startY = e.clientY;
        
        // Get current position
        initialLeft = parseInt(panel.style.left) || appState.panelState.position.x;
        initialTop = parseInt(panel.style.top) || appState.panelState.position.y;
        
        isDragging = true;
        panel.classList.add('dragging');
        
        // Add move and end listeners
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
    
    function onMouseMove(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        // Calculate new position
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        // Apply new position with hardware acceleration
        panel.style.left = `${newLeft}px`;
        panel.style.top = `${newTop}px`;
        panel.style.transform = `translate3d(0, 0, 0)`;
    }
    
    function onMouseUp(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        // Calculate final position
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        // Update position
        panel.style.left = `${newLeft}px`;
        panel.style.top = `${newTop}px`;
        panel.style.transform = `translate3d(0, 0, 0)`;
        
        // Save new position
        appState.panelState.position = { x: newLeft, y: newTop };
        savePanelState();
        
        isDragging = false;
        panel.classList.remove('dragging');
        
        // Remove event listeners
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    }
}

// Toggle panel pin state
function togglePanelPin() {
    const panel = document.getElementById('overlayControlPanel');
    const pinBtn = document.getElementById('pinPanelBtn');
    
    appState.panelState.pinned = !appState.panelState.pinned;
    
    if (appState.panelState.pinned) {
        pinBtn.classList.add('pinned');
        pinBtn.innerHTML = '<i class="fas fa-thumbtack"></i>';
        panel.classList.add('pinned');
    } else {
        pinBtn.classList.remove('pinned');
        pinBtn.innerHTML = '<i class="fas fa-thumbtack"></i>';
        panel.classList.remove('pinned');
    }
    
    savePanelState();
}

// Handle video import
function handleImportVideo() {
    document.getElementById('videoInput').click();
}

function handleVideoSelected(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // Clear existing overlays
    clearOverlays();
    
    // Create blob URL for the video
    const videoUrl = URL.createObjectURL(file);
    appState.videoUrl = videoUrl;
    appState.videoBlob = file;
    
    // Set video source
    const videoPlayer = document.getElementById('videoPlayer');
    videoPlayer.src = videoUrl;
    
    // Save state
    saveStateToDB();
    
    // Reset file input
    event.target.value = '';
}

// Handle adding text overlay - NOW OPENS MODAL
function handleAddText() {
    // If there's a selected text element, open modal with its content for editing
    if (appState.selectedElement && appState.selectedElementType === 'text') {
        openTextModalForEditing(appState.selectedElement.id);
    } else {
        // Otherwise open modal for new text
        openTextModalForNew();
    }
}

// Open text modal for new text
function openTextModalForNew() {
    appState.editingTextId = null;
    
    // Reset text input
    const textInput = document.getElementById('textInput');
    textInput.value = '';
    textInput.placeholder = 'Type your text here... Press Enter for new line.';
    
    // Update character count
    document.getElementById('charCount').textContent = '0';
    
    // Update button text
    document.getElementById('addTextConfirmBtn').innerHTML = '<i class="fas fa-plus"></i> Add Text';
    
    // Show modal
    const modal = document.getElementById('textModal');
    modal.style.display = 'flex';
    
    // Focus textarea
    setTimeout(() => {
        textInput.focus();
    }, 100);
}

// Open text modal for editing existing text
function openTextModalForEditing(textId) {
    appState.editingTextId = textId;
    
    // Find the text overlay in appState
    const overlayIndex = appState.overlays.findIndex(o => o.id === textId);
    if (overlayIndex === -1) return;
    
    const textOverlay = appState.overlays[overlayIndex];
    
    // Set text input value
    const textInput = document.getElementById('textInput');
    textInput.value = textOverlay.content;
    
    // Update character count
    document.getElementById('charCount').textContent = textOverlay.content.length;
    
    // Update button text
    document.getElementById('addTextConfirmBtn').innerHTML = '<i class="fas fa-save"></i> Update Text';
    
    // Show modal
    const modal = document.getElementById('textModal');
    modal.style.display = 'flex';
    
    // Focus textarea
    setTimeout(() => {
        textInput.focus();
        textInput.select();
    }, 100);
}

// Handle confirm button in text modal
function handleAddTextConfirm() {
    const textInput = document.getElementById('textInput');
    const textContent = textInput.value.trim();
    
    if (!textContent) {
        alert('Please enter some text');
        return;
    }
    
    if (appState.editingTextId) {
        // Update existing text overlay
        updateTextOverlay(appState.editingTextId, textContent);
    } else {
        // Create new text overlay
        createTextOverlayFromModal(textContent);
    }
    
    // Close modal
    closeTextModal();
}

// Close text modal
function closeTextModal() {
    document.getElementById('textModal').style.display = 'none';
    appState.editingTextId = null;
}

// Create text overlay from modal input
function createTextOverlayFromModal(content) {
    // Default position (center of video stage)
    const videoStage = document.getElementById('videoStage');
    const stageRect = videoStage.getBoundingClientRect();
    
    const position = {
        x: stageRect.width / 2 - 50,
        y: stageRect.height / 2 - 20
    };
    
    // Create unique ID
    const id = 'text_' + Date.now() + Math.random().toString(36).substr(2, 9);
    
    // Create text overlay
    createTextOverlay(content, {
        color: '#ffffff',
        fontSize: '24px',
        backgroundColor: '#000000',
        backgroundOpacity: '0.5',
        borderRadius: '0px',
        fontFamily: appState.currentFont
    }, position, id);
}

// Update existing text overlay
function updateTextOverlay(textId, newContent) {
    // Find the text element in DOM
    const textElement = document.getElementById(textId);
    if (!textElement) return;
    
    // Update text content
    textElement.textContent = newContent;
    
    // Update in app state
    const overlayIndex = appState.overlays.findIndex(o => o.id === textId);
    if (overlayIndex !== -1) {
        appState.overlays[overlayIndex].content = newContent;
        
        // Save state
        saveStateToDB();
    }
}

// Handle edit text button in style panel
function handleEditTextButton() {
    if (!appState.selectedElement || appState.selectedElementType !== 'text') {
        alert('Please select a text element first');
        return;
    }
    
    // Open modal for editing the selected text
    openTextModalForEditing(appState.selectedElement.id);
}

function createTextOverlay(content, styles, position, id = null, isRestoring = false) {
    const overlayContainer = document.getElementById('overlayContainer');
    
    // Create text element
    const textElement = document.createElement('div');
    textElement.className = 'overlay-item text-overlay';
    textElement.textContent = content;
    
    // Apply styles
    textElement.style.color = styles.color;
    textElement.style.fontSize = styles.fontSize;
    textElement.style.backgroundColor = `rgba(${hexToRgb(styles.backgroundColor)}, ${parseInt(styles.backgroundOpacity) / 100})`;
    textElement.style.borderRadius = styles.borderRadius;
    textElement.style.fontFamily = styles.fontFamily;
    textElement.style.left = `${position.x}px`;
    textElement.style.top = `${position.y}px`;
    
    // Add unique ID
    if (!id) {
        id = 'text_' + Date.now() + Math.random().toString(36).substr(2, 9);
    }
    textElement.id = id;
    
    // Add double-tap listener for editing
    textElement.addEventListener('dblclick', function(e) {
        e.preventDefault();
        e.stopPropagation();
        openTextModalForEditing(id);
    });
    
    // Add to container
    overlayContainer.appendChild(textElement);
    
    // Make draggable
    makeDraggable(textElement, 'text');
    
    // Add to app state
    if (!isRestoring) {
        appState.overlays.push({
            id: id,
            type: 'text',
            content: content,
            styles: styles,
            position: position
        });
        
        // Save state
        saveStateToDB();
    }
    
    // Select this element
    selectElement(textElement, 'text');
    
    return textElement;
}

// Handle style button
function handleStyleButton() {
    if (!appState.selectedElement || appState.selectedElementType !== 'text') {
        alert('Please select a text element first');
        return;
    }
    
    // Populate style panel with current values
    const textElement = appState.selectedElement;
    
    // Get current color (convert rgb to hex if needed)
    let color = textElement.style.color || '#ffffff';
    if (color.startsWith('rgb')) {
        color = rgbToHex(color);
    }
    document.getElementById('textColorPicker').value = color;
    
    // Get current font size
    const fontSize = parseInt(textElement.style.fontSize) || 24;
    document.getElementById('fontSizeSlider').value = fontSize;
    document.getElementById('fontSizeValue').textContent = fontSize;
    
    // Get background color
    let bgColor = '#000000';
    const bg = textElement.style.backgroundColor;
    if (bg && bg.startsWith('rgba')) {
        // Extract RGB values from rgba
        const rgbMatch = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (rgbMatch) {
            bgColor = rgbToHex(`rgb(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]})`);
        }
    }
    document.getElementById('bgColorPicker').value = bgColor;
    
    // Get background opacity
    let bgOpacity = 50;
    if (bg && bg.startsWith('rgba')) {
        const opacityMatch = bg.match(/rgba?\([^)]*,\s*([^)]*)\)/);
        if (opacityMatch) {
            bgOpacity = Math.round(parseFloat(opacityMatch[1]) * 100);
        }
    }
    document.getElementById('bgOpacitySlider').value = bgOpacity;
    document.getElementById('bgOpacityValue').textContent = bgOpacity;
    
    // Get border radius
    const borderRadius = parseInt(textElement.style.borderRadius) || 0;
    document.getElementById('radiusSlider').value = borderRadius;
    document.getElementById('radiusValue').textContent = borderRadius;
    
    // Show style panel
    document.getElementById('stylePanel').style.display = 'block';
    document.getElementById('fontPanel').style.display = 'none';
    document.getElementById('overlayControlPanel').style.display = 'none';
    
    // Update slider value displays in real-time
    document.getElementById('fontSizeSlider').addEventListener('input', function() {
        document.getElementById('fontSizeValue').textContent = this.value;
    });
    
    document.getElementById('bgOpacitySlider').addEventListener('input', function() {
        document.getElementById('bgOpacityValue').textContent = this.value;
    });
    
    document.getElementById('radiusSlider').addEventListener('input', function() {
        document.getElementById('radiusValue').textContent = this.value;
    });
}

function closeStylePanel() {
    document.getElementById('stylePanel').style.display = 'none';
}

function applyStyles() {
    if (!appState.selectedElement || appState.selectedElementType !== 'text') return;
    
    const textElement = appState.selectedElement;
    const id = textElement.id;
    
    // Get style values
    const color = document.getElementById('textColorPicker').value;
    const fontSize = document.getElementById('fontSizeSlider').value + 'px';
    const bgColor = document.getElementById('bgColorPicker').value;
    const bgOpacity = document.getElementById('bgOpacitySlider').value;
    const borderRadius = document.getElementById('radiusSlider').value + 'px';
    
    // Apply styles to element
    textElement.style.color = color;
    textElement.style.fontSize = fontSize;
    textElement.style.backgroundColor = `rgba(${hexToRgb(bgColor)}, ${parseInt(bgOpacity) / 100})`;
    textElement.style.borderRadius = borderRadius;
    
    // Update in app state
    const overlayIndex = appState.overlays.findIndex(o => o.id === id);
    if (overlayIndex !== -1) {
        appState.overlays[overlayIndex].styles = {
            color: color,
            fontSize: fontSize,
            backgroundColor: bgColor,
            backgroundOpacity: bgOpacity,
            borderRadius: borderRadius,
            fontFamily: appState.currentFont
        };
    }
    
    // Save state
    saveStateToDB();
    
    // Close panel
    closeStylePanel();
}

// Handle overlay image
function handleAddOverlay() {
    document.getElementById('imageInput').click();
}

function handleImageSelected(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    // Create image URL
    const imageUrl = URL.createObjectURL(file);
    
    // Default position (center of video stage)
    const videoStage = document.getElementById('videoStage');
    const stageRect = videoStage.getBoundingClientRect();
    
    const position = {
        x: stageRect.width / 2 - 100,
        y: stageRect.height / 2 - 100
    };
    
    // Create image overlay
    createImageOverlay(imageUrl, position, { x: 1, y: 1 }, 0);
    
    // Reset file input
    event.target.value = '';
}

function createImageOverlay(src, position, scale, rotation = 0, id = null, isRestoring = false) {
    const overlayContainer = document.getElementById('overlayContainer');
    
    // Create image element
    const imgElement = document.createElement('img');
    imgElement.className = 'overlay-item image-overlay';
    imgElement.src = src;
    
    // Set initial position and scale
    imgElement.style.left = `${position.x}px`;
    imgElement.style.top = `${position.y}px`;
    
    // Apply combined transformation
    applyImageTransform(imgElement, 0, 0, scale.x, scale.y, rotation);
    
    // Add unique ID
    if (!id) {
        id = 'img_' + Date.now() + Math.random().toString(36).substr(2, 9);
    }
    imgElement.id = id;
    
    // Store transformation data as data attributes
    imgElement.dataset.translateX = '0';
    imgElement.dataset.translateY = '0';
    imgElement.dataset.scaleX = scale.x.toString();
    imgElement.dataset.scaleY = scale.y.toString();
    imgElement.dataset.rotation = rotation.toString();
    
    // Add to container
    overlayContainer.appendChild(imgElement);
    
    // Make draggable and pinchable
    makeDraggable(imgElement, 'image');
    makePinchAndRotate(imgElement);
    
    // Add to app state
    if (!isRestoring) {
        appState.overlays.push({
            id: id,
            type: 'image',
            src: src,
            position: position,
            scale: scale,
            rotation: rotation
        });
        
        // Save state
        saveStateToDB();
    }
    
    // Select this element
    selectElement(imgElement, 'image');
    
    return imgElement;
}

// Apply combined transformation to image
function applyImageTransform(element, translateX, translateY, scaleX, scaleY, rotation) {
    // Update data attributes
    element.dataset.translateX = translateX.toString();
    element.dataset.translateY = translateY.toString();
    element.dataset.scaleX = scaleX.toString();
    element.dataset.scaleY = scaleY.toString();
    element.dataset.rotation = rotation.toString();
    
    // Apply combined transformation with hardware acceleration
    element.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY}) rotate(${rotation}deg)`;
}

// Get current transformation values from element
function getImageTransform(element) {
    return {
        translateX: parseFloat(element.dataset.translateX) || 0,
        translateY: parseFloat(element.dataset.translateY) || 0,
        scaleX: parseFloat(element.dataset.scaleX) || 1,
        scaleY: parseFloat(element.dataset.scaleY) || 1,
        rotation: parseFloat(element.dataset.rotation) || 0
    };
}

// Handle font button
function handleFontButton() {
    document.getElementById('fontPanel').style.display = 'block';
    document.getElementById('stylePanel').style.display = 'none';
    document.getElementById('overlayControlPanel').style.display = 'none';
}

function closeFontPanel() {
    document.getElementById('fontPanel').style.display = 'none';
}
// Font Import Logic
async function handleFontImport(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fontName = file.name.split('.')[0].replace(/\s+/g, '_');
    const reader = new FileReader();

    reader.onload = async function(e) {
        const fontData = e.target.result;
        
        // Save to DB
        const transaction = db.transaction([FONT_STORE_NAME], 'readwrite');
        const store = transaction.objectStore(FONT_STORE_NAME);
        store.put({ name: fontName, data: fontData });

                applyFontToApp(fontName, fontData);
        addFontToUI(fontName);
        // අලුතින් import කරන font එක එවෙලේම select කරපු text එකට apply කිරීම
        changeFontFamily(fontName); 
        alert('Font "' + fontName + '" successfully imported and applied!');
    };
    reader.readAsDataURL(file);
}

function applyFontToApp(name, data) {
    const newStyle = document.createElement('style');
    newStyle.textContent = `
        @font-face {
            font-family: "${name}";
            src: url("${data}");
        }
    `;
    document.head.appendChild(newStyle);
}

function addFontToUI(name) {
    const fontList = document.getElementById('fontList');
    const div = document.createElement('div');
    div.className = 'font-option custom-font';
    div.setAttribute('data-font', name);
    div.style.fontFamily = name;
    div.innerHTML = `<span>${name}</span> <i class="fas fa-check-circle" style="font-size:12px; opacity:0.5;"></i>`;
    
    div.addEventListener('click', function() {
        changeFontFamily(name);
    });
    
    fontList.appendChild(div);
}

async function loadSavedFonts() {
    if (!db) return;
    const transaction = db.transaction([FONT_STORE_NAME], 'readonly');
    const store = transaction.objectStore(FONT_STORE_NAME);
    const request = store.getAll();

    request.onsuccess = (event) => {
        const fonts = event.target.result;
        fonts.forEach(font => {
            applyFontToApp(font.name, font.data);
            addFontToUI(font.name);
        });
    };
}


function changeFontFamily(font) {
    // Font නම වටා quotes එකතු කිරීම (විශේෂයෙන් spaces තියෙන custom fonts සඳහා)
    const fontValue = `"${font}", sans-serif`;
    appState.currentFont = font;
    
    // Apply to selected text element
    if (appState.selectedElement && appState.selectedElementType === 'text') {
        // DOM එකට font එක apply කිරීම
        appState.selectedElement.style.fontFamily = fontValue;
        
        // App State එක update කිරීම
        const id = appState.selectedElement.id;
        const overlayIndex = appState.overlays.findIndex(o => o.id === id);
        if (overlayIndex !== -1) {
            if (!appState.overlays[overlayIndex].styles) {
                appState.overlays[overlayIndex].styles = {};
            }
            appState.overlays[overlayIndex].styles.fontFamily = fontValue;
        }
        
        // IndexedDB එකට save කිරීම
        saveStateToDB();
    }
    
    closeFontPanel();
}


// Show overlay control panel
function showOverlayControlPanel(element) {
    const panel = document.getElementById('overlayControlPanel');
    const transform = getImageTransform(element);
    const rotation = transform.rotation;
    const scale = transform.scaleX; // Assuming uniform scaling
    
    // Update control values
    document.getElementById('rotationValue').textContent = Math.round(rotation);
    document.getElementById('rotationSlider').value = Math.round(rotation);
    
    const scalePercent = Math.round(scale * 100);
    document.getElementById('scaleValue').textContent = scalePercent;
    document.getElementById('scaleSlider').value = scalePercent;
    
    // Apply saved position
    panel.style.left = `${appState.panelState.position.x}px`;
    panel.style.top = `${appState.panelState.position.y}px`;
    
    // Show panel
    panel.style.display = 'block';
    document.getElementById('stylePanel').style.display = 'none';
    document.getElementById('fontPanel').style.display = 'none';
}

function closeOverlayControlPanel() {
    document.getElementById('overlayControlPanel').style.display = 'none';
}

function deleteSelectedOverlay() {
    if (!appState.selectedElement || appState.selectedElementType !== 'image') return;
    
    const id = appState.selectedElement.id;
    
    // Remove from DOM
    appState.selectedElement.remove();
    
    // Remove from app state
    const overlayIndex = appState.overlays.findIndex(o => o.id === id);
    if (overlayIndex !== -1) {
        appState.overlays.splice(overlayIndex, 1);
    }
    
    // Reset selection
    appState.selectedElement = null;
    appState.selectedElementType = null;
    
    // Save state
    saveStateToDB();
    
    // Close panel
    closeOverlayControlPanel();
}

function rotateSelectedOverlay(angle, reset = false, fromSlider = false) {
    if (!appState.selectedElement || appState.selectedElementType !== 'image') return;
    
    const element = appState.selectedElement;
    const transform = getImageTransform(element);
    
    let newRotation;
    if (reset && angle === 0) {
        newRotation = 0;
    } else if (fromSlider) {
        newRotation = angle;
    } else {
        newRotation = transform.rotation + angle;
    }
    
    // Normalize rotation to 0-360 degrees
    newRotation = ((newRotation % 360) + 360) % 360;
    
    // Apply rotation
    applyImageTransform(
        element, 
        transform.translateX, 
        transform.translateY, 
        transform.scaleX, 
        transform.scaleY, 
        newRotation
    );
    
    // Update control panel
    document.getElementById('rotationValue').textContent = Math.round(newRotation);
    document.getElementById('rotationSlider').value = Math.round(newRotation);
    
    // Update app state
    const id = element.id;
    const overlayIndex = appState.overlays.findIndex(o => o.id === id);
    if (overlayIndex !== -1) {
        appState.overlays[overlayIndex].rotation = newRotation;
        
        // Save state
        saveStateToDB();
    }
}

function scaleSelectedOverlay(scaleDelta, reset = false, fromSlider = false) {
    if (!appState.selectedElement || appState.selectedElementType !== 'image') return;
    
    const element = appState.selectedElement;
    const transform = getImageTransform(element);
    
    let newScaleX, newScaleY;
    if (reset && scaleDelta === 0) {
        newScaleX = 1;
        newScaleY = 1;
    } else if (fromSlider) {
        newScaleX = scaleDelta;
        newScaleY = scaleDelta;
    } else {
        newScaleX = transform.scaleX + scaleDelta;
        newScaleY = transform.scaleY + scaleDelta;
    }
    
    // Limit scale range
    newScaleX = Math.max(0.25, Math.min(3, newScaleX));
    newScaleY = Math.max(0.25, Math.min(3, newScaleY));
    
    // Apply scaling
    applyImageTransform(
        element, 
        transform.translateX, 
        transform.translateY, 
        newScaleX, 
        newScaleY, 
        transform.rotation
    );
    
    // Update control panel
    const scalePercent = Math.round(newScaleX * 100);
    document.getElementById('scaleValue').textContent = scalePercent;
    document.getElementById('scaleSlider').value = scalePercent;
    
    // Update app state
    const id = element.id;
    const overlayIndex = appState.overlays.findIndex(o => o.id === id);
    if (overlayIndex !== -1) {
        appState.overlays[overlayIndex].scale = { x: newScaleX, y: newScaleY };
        
        // Save state
        saveStateToDB();
    }
}

// Handle export
function handleExport() {
    if (!appState.videoUrl) {
        alert('Please import a video first');
        return;
    }
    
    // Show export modal
    const modal = document.getElementById('exportModal');
    modal.style.display = 'flex';
    
    // Reset progress
    document.getElementById('exportProgressBar').style.width = '0%';
    document.getElementById('exportStatus').textContent = 'Preparing export...';
    document.getElementById('downloadExport').style.display = 'none';
    
    // Simulate export process
    simulateExport();
}

function simulateExport() {
    let progress = 0;
    const progressBar = document.getElementById('exportProgressBar');
    const status = document.getElementById('exportStatus');
    
    const interval = setInterval(() => {
        progress += 5;
        progressBar.style.width = `${progress}%`;
        
        if (progress <= 30) {
            status.textContent = 'Processing video...';
        } else if (progress <= 70) {
            status.textContent = 'Rendering overlays...';
        } else if (progress <= 90) {
            status.textContent = 'Finalizing export...';
        } else {
            status.textContent = 'Export complete!';
            clearInterval(interval);
            
            // Show download button
            document.getElementById('downloadExport').style.display = 'block';
        }
    }, 200);
}

function closeExportModal() {
    document.getElementById('exportModal').style.display = 'none';
}

function downloadExportedVideo() {
    // In a real implementation, this would download the actual exported video
    // For this demo, we'll create a simple download link
    const link = document.createElement('a');
    link.href = '#';
    link.download = 'shadow_video_edit.mp4';
    link.textContent = 'Download would start here in a real app';
    document.body.appendChild(link);
    
    alert('In a real implementation, this would download the exported video with all overlays applied.\n\nFor this demo, we would use the Canvas API to render the video frames with overlays and encode them into a video file.');
    
    document.body.removeChild(link);
    closeExportModal();
}

// Video controls
function togglePlayPause() {
    const videoPlayer = document.getElementById('videoPlayer');
    
    if (videoPlayer.paused) {
        videoPlayer.play();
        appState.isPlaying = true;
    } else {
        videoPlayer.pause();
        appState.isPlaying = false;
    }
    
    updatePlayPauseButton();
}

function updatePlayPauseButton() {
    const playPauseBtn = document.getElementById('playPauseBtn');
    const icon = playPauseBtn.querySelector('i');
    
    if (appState.isPlaying) {
        icon.className = 'fas fa-pause';
    } else {
        icon.className = 'fas fa-play';
    }
}

function toggleFullscreen() {
    const videoStageContainer = document.querySelector('.video-stage-container');
    
    if (!appState.isFullscreen) {
        if (videoStageContainer.requestFullscreen) {
            videoStageContainer.requestFullscreen();
        } else if (videoStageContainer.webkitRequestFullscreen) {
            videoStageContainer.webkitRequestFullscreen();
        } else if (videoStageContainer.mozRequestFullScreen) {
            videoStageContainer.mozRequestFullScreen();
        } else if (videoStageContainer.msRequestFullscreen) {
            videoStageContainer.msRequestFullscreen();
        }
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
            document.webkitExitFullscreen();
        } else if (document.mozCancelFullScreen) {
            document.mozCancelFullScreen();
        } else if (document.msExitFullscreen) {
            document.msExitFullscreen();
        }
    }
}

function handleFullscreenChange() {
    appState.isFullscreen = !appState.isFullscreen;
}

// Element selection
function selectElement(element, type) {
    // Deselect previous element
    if (appState.selectedElement) {
        appState.selectedElement.classList.remove('selected');
    }
    
    // Select new element
    element.classList.add('selected');
    appState.selectedElement = element;
    appState.selectedElementType = type;
    
    // If it's an image overlay, show the control panel
    if (type === 'image') {
        showOverlayControlPanel(element);
    } else {
        document.getElementById('overlayControlPanel').style.display = 'none';
    }
}

function clearOverlays() {
    const overlayContainer = document.getElementById('overlayContainer');
    overlayContainer.innerHTML = '';
    appState.overlays = [];
    appState.selectedElement = null;
    appState.selectedElementType = null;
    document.getElementById('overlayControlPanel').style.display = 'none';
}

// Draggable functionality (Updated for combined transforms)
function makeDraggable(element, type) {
    let isDragging = false;
    let startX, startY;
    let initialLeft, initialTop;
    let tapCount = 0;
    let tapTimer = null;
    let initialTransform = null;
    
    element.addEventListener('touchstart', function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        // Double-tap detection
        tapCount++;
        
        if (tapCount === 1) {
            tapTimer = setTimeout(() => {
                tapCount = 0;
                // Single tap - select element
                selectElement(element, type);
                
                // Start dragging
                const touch = e.touches[0];
                startX = touch.clientX;
                startY = touch.clientY;
                
                // Get current position from style
                initialLeft = parseInt(element.style.left) || 0;
                initialTop = parseInt(element.style.top) || 0;
                
                // Get current transform for images
                if (type === 'image') {
                    initialTransform = getImageTransform(element);
                }
                
                isDragging = true;
                element.classList.add('dragging');
            }, 300);
        } else if (tapCount === 2) {
            clearTimeout(tapTimer);
            tapCount = 0;
            
            if (type === 'text') {
                // Double tap - open text modal for editing
                openTextModalForEditing(element.id);
            }
            return;
        }
    });
    
    element.addEventListener('touchmove', function(e) {
        if (!isDragging || e.touches.length !== 1) return;
        
        e.preventDefault();
        e.stopPropagation();
        
        const touch = e.touches[0];
        const deltaX = touch.clientX - startX;
        const deltaY = touch.clientY - startY;
        
        if (type === 'text') {
            // For text elements, use translate3d during drag
            element.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
        } else if (type === 'image' && initialTransform) {
            // For image elements, update translation while preserving scale and rotation
            applyImageTransform(
                element,
                deltaX,
                deltaY,
                initialTransform.scaleX,
                initialTransform.scaleY,
                initialTransform.rotation
            );
        }
    });
    
    element.addEventListener('touchend', function(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        e.stopPropagation();
        
        const touch = e.changedTouches[0];
        const deltaX = touch.clientX - startX;
        const deltaY = touch.clientY - startY;
        
        // Update absolute position
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        element.style.left = `${newLeft}px`;
        element.style.top = `${newTop}px`;
        
        if (type === 'text') {
            // Reset transform for text
            element.style.transform = 'translate3d(0, 0, 0)';
        } else if (type === 'image') {
            // Reset translation in transform (position is stored in left/top)
            const transform = getImageTransform(element);
            applyImageTransform(
                element,
                0,
                0,
                transform.scaleX,
                transform.scaleY,
                transform.rotation
            );
        }
        
        // Update in app state
        const id = element.id;
        const overlayIndex = appState.overlays.findIndex(o => o.id === id);
        if (overlayIndex !== -1) {
            appState.overlays[overlayIndex].position = {
                x: newLeft,
                y: newTop
            };
            
            // Save state
            saveStateToDB();
        }
        
        isDragging = false;
        element.classList.remove('dragging');
        initialTransform = null;
    });
    
    // Also handle mouse events for testing on desktop
    element.addEventListener('mousedown', function(e) {
        e.preventDefault();
        e.stopPropagation();
        
        selectElement(element, type);
        
        startX = e.clientX;
        startY = e.clientY;
        
        initialLeft = parseInt(element.style.left) || 0;
        initialTop = parseInt(element.style.top) || 0;
        
        if (type === 'image') {
            initialTransform = getImageTransform(element);
        }
        
        isDragging = true;
        element.classList.add('dragging');
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
    
    // Double-click for desktop text editing
    if (type === 'text') {
        element.addEventListener('dblclick', function(e) {
            e.preventDefault();
            e.stopPropagation();
            openTextModalForEditing(element.id);
        });
    }
    
    function onMouseMove(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        if (type === 'text') {
            element.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
        } else if (type === 'image' && initialTransform) {
            applyImageTransform(
                element,
                deltaX,
                deltaY,
                initialTransform.scaleX,
                initialTransform.scaleY,
                initialTransform.rotation
            );
        }
    }
    
    function onMouseUp(e) {
        if (!isDragging) return;
        
        e.preventDefault();
        
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        
        const newLeft = initialLeft + deltaX;
        const newTop = initialTop + deltaY;
        
        element.style.left = `${newLeft}px`;
        element.style.top = `${newTop}px`;
        
        if (type === 'text') {
            element.style.transform = 'translate3d(0, 0, 0)';
        } else if (type === 'image') {
            const transform = getImageTransform(element);
            applyImageTransform(
                element,
                0,
                0,
                transform.scaleX,
                transform.scaleY,
                transform.rotation
            );
        }
        
        // Update in app state
        const id = element.id;
        const overlayIndex = appState.overlays.findIndex(o => o.id === id);
        if (overlayIndex !== -1) {
            appState.overlays[overlayIndex].position = {
                x: newLeft,
                y: newTop
            };
            
            // Save state
            saveStateToDB();
        }
        
        isDragging = false;
        element.classList.remove('dragging');
        initialTransform = null;
        
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    }
}

// Pinch-to-zoom and rotation functionality for images
function makePinchAndRotate(element) {
    let initialDistance = 0;
    let initialScale = 1;
    let initialRotation = 0;
    let initialAngle = 0;
    let isPinching = false;
    let lastTransform = null;
    
    element.addEventListener('touchstart', function(e) {
        if (e.touches.length === 2) {
            e.preventDefault();
            e.stopPropagation();
            
            // Select the element when starting pinch gesture
            selectElement(element, 'image');
            
            // Get current transform
            lastTransform = getImageTransform(element);
            initialScale = lastTransform.scaleX; // Assuming uniform scaling
            initialRotation = lastTransform.rotation;
            
            // Calculate initial distance and angle between two fingers
            const touch1 = e.touches[0];
            const touch2 = e.touches[1];
            
            const dx = touch2.clientX - touch1.clientX;
            const dy = touch2.clientY - touch1.clientY;
            
            initialDistance = Math.sqrt(dx * dx + dy * dy);
            initialAngle = Math.atan2(dy, dx) * (180 / Math.PI);
            
            isPinching = true;
            appState.lastGestureState.isPinching = true;
        }
    });
    
    element.addEventListener('touchmove', function(e) {
        if (!isPinching || e.touches.length !== 2) return;
        
        e.preventDefault();
        e.stopPropagation();
        
        const touch1 = e.touches[0];
        const touch2 = e.touches[1];
        
        // Calculate current distance and angle
        const dx = touch2.clientX - touch1.clientX;
        const dy = touch2.clientY - touch1.clientY;
        
        const currentDistance = Math.sqrt(dx * dx + dy * dy);
        const currentAngle = Math.atan2(dy, dx) * (180 / Math.PI);
        
        // Calculate scale change
        const scaleChange = currentDistance / initialDistance;
        const newScale = Math.max(0.25, Math.min(3, initialScale * scaleChange));
        
        // Calculate rotation change
        const angleChange = currentAngle - initialAngle;
        let newRotation = initialRotation + angleChange;
        
        // Normalize rotation to 0-360 degrees
        newRotation = ((newRotation % 360) + 360) % 360;
        
        // Apply combined transformation
        applyImageTransform(
            element,
            lastTransform.translateX,
            lastTransform.translateY,
            newScale,
            newScale, // Uniform scaling
            newRotation
        );
        
        // Update control panel if visible
        if (appState.selectedElement === element) {
            const scalePercent = Math.round(newScale * 100);
            document.getElementById('scaleValue').textContent = scalePercent;
            document.getElementById('scaleSlider').value = scalePercent;
            
            document.getElementById('rotationValue').textContent = Math.round(newRotation);
            document.getElementById('rotationSlider').value = Math.round(newRotation);
        }
    });
    
    element.addEventListener('touchend', function(e) {
        if (isPinching && e.touches.length < 2) {
            isPinching = false;
            appState.lastGestureState.isPinching = false;
            
            // Save the new transformation to app state
            const id = element.id;
            const overlayIndex = appState.overlays.findIndex(o => o.id === id);
            if (overlayIndex !== -1) {
                const transform = getImageTransform(element);
                appState.overlays[overlayIndex].scale = { x: transform.scaleX, y: transform.scaleY };
                appState.overlays[overlayIndex].rotation = transform.rotation;
                
                // Save state
                saveStateToDB();
            }
            
            lastTransform = null;
        }
    });
}

// Initialize touch event handlers for the document
function initTouchHandlers() {
    // Close panels when tapping outside
    document.addEventListener('touchstart', function(e) {
        const stylePanel = document.getElementById('stylePanel');
        const fontPanel = document.getElementById('fontPanel');
        const textModal = document.getElementById('textModal');
        const overlayControlPanel = document.getElementById('overlayControlPanel');
        const overlayControlPanelHeader = overlayControlPanel.querySelector('.draggable-header');
        
        if (stylePanel.style.display === 'block' && 
            !stylePanel.contains(e.target) && 
            !document.getElementById('styleBtn').contains(e.target)) {
            closeStylePanel();
        }
        
        if (fontPanel.style.display === 'block' && 
            !fontPanel.contains(e.target) && 
            !document.getElementById('fontBtn').contains(e.target)) {
            closeFontPanel();
        }
        
        if (overlayControlPanel.style.display === 'block' && 
            !overlayControlPanel.contains(e.target) && 
            !document.getElementById('overlayBtn').contains(e.target)) {
            // Don't close if clicking on draggable header (handled separately)
            if (!overlayControlPanelHeader.contains(e.target)) {
                closeOverlayControlPanel();
            }
        }
        
        if (textModal.style.display === 'flex' && 
            !textModal.contains(e.target)) {
            // Don't close if clicking on text modal background
            // Only close if clicking outside the modal content
            if (!e.target.closest('.modal-content')) {
                closeTextModal();
            }
        }
        
        // Deselect element when tapping outside (but not on toolbar buttons or during pinch)
        if (appState.selectedElement && 
            !appState.selectedElement.contains(e.target) && 
            !e.target.classList.contains('toolbar-btn') &&
            !e.target.closest('.toolbar-btn') &&
            !stylePanel.contains(e.target) &&
            !fontPanel.contains(e.target) &&
            !textModal.contains(e.target) &&
            !overlayControlPanel.contains(e.target) &&
            !appState.lastGestureState.isPinching) {
            
            appState.selectedElement.classList.remove('selected');
            appState.selectedElement = null;
            appState.selectedElementType = null;
            
            // Close overlay control panel if open
            if (overlayControlPanel.style.display === 'block') {
                closeOverlayControlPanel();
            }
        }
    });
    
    // Reset pinch state when all touches end
    document.addEventListener('touchend', function(e) {
        if (e.touches.length === 0) {
            appState.lastGestureState.isPinching = false;
        }
    });
}

// Utility functions
function hexToRgb(hex) {
    // Remove # if present
    hex = hex.replace('#', '');
    
    // Parse hex values
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    
    return `${r}, ${g}, ${b}`;
}

function rgbToHex(rgb) {
    // Extract RGB values
    const match = rgb.match(/rgb?\((\d+),\s*(\d+),\s*(\d+)/);
    if (!match) return '#000000';
    
    const r = parseInt(match[1]);
    const g = parseInt(match[2]);
    const b = parseInt(match[3]);
    
    // Convert to hex
    return '#' + 
        ((1 << 24) + (r << 16) + (g << 8) + b)
        .toString(16)
        .slice(1)
        .toUpperCase();
}