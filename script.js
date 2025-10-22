document.addEventListener('DOMContentLoaded', () => {
    const tabs = document.querySelectorAll('.tab-btn');
    const formContainers = document.querySelectorAll('.form-container');
    const qrForm = document.getElementById('qr-form');
    const qrCodeContainer = document.getElementById('qrcode');
    const downloadBtn = document.getElementById('downloadBtn');
    const saveBtn = document.getElementById('saveBtn');
    const historyList = document.getElementById('history-list');

    let currentType = 'url'; // Default type
    let qrCodeInstance = null;
    let currentQRData = null; // To store the data of the generated QR code
    let history = [];

    // --- 1. History Management ---

    // Load history from localStorage
    function loadHistory() {
        const savedHistory = localStorage.getItem('qrHistory');
        if (savedHistory) {
            history = JSON.parse(savedHistory);
        }
        renderHistory();
    }

    // Save history to localStorage
    function saveHistory() {
        localStorage.setItem('qrHistory', JSON.stringify(history));
    }

    // Render history items in the UI
    function renderHistory() {
        historyList.innerHTML = ''; // Clear current list
        if (history.length === 0) {
            historyList.innerHTML = '<p class="text-gray-400">No saved QR codes yet.</p>';
            return;
        }

        history.forEach((item, index) => {
            const itemEl = document.createElement('div');
            itemEl.className = 'bg-gray-700 p-3 rounded-lg flex justify-between items-center';

            const textEl = document.createElement('span');
            textEl.className = 'text-white text-sm truncate';
            textEl.textContent = `${item.type.toUpperCase()}: ${item.data.substring(0, 30)}...`;

            const buttonsEl = document.createElement('div');
            buttonsEl.className = 'flex gap-2';

            const loadBtn = document.createElement('button');
            loadBtn.textContent = 'Load';
            loadBtn.className = 'load-btn text-xs bg-blue-600 hover:bg-blue-700 text-white py-1 px-2 rounded';
            loadBtn.dataset.index = index;

            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = 'Delete';
            deleteBtn.className = 'delete-btn text-xs bg-red-600 hover:bg-red-700 text-white py-1 px-2 rounded';
            deleteBtn.dataset.index = index;

            buttonsEl.appendChild(loadBtn);
            buttonsEl.appendChild(deleteBtn);
            itemEl.appendChild(textEl);
            itemEl.appendChild(buttonsEl);
            historyList.appendChild(itemEl);
        });
    }

    // Add a new item to history
    function addToHistory(type, data) {
        // Avoid duplicates
        if (!history.some(item => item.data === data)) {
            history.unshift({ type, data, timestamp: new Date().toISOString() }); // Add to the beginning
            if (history.length > 20) { // Keep history size manageable
                history.pop();
            }
            saveHistory();
            renderHistory();
        }
    }

    // --- Helper: Show Toast Notification ---
    function showToast(message, isError = false) {
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.className = `toast ${isError ? 'error' : ''}`;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('show');
        }, 100);

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                document.body.removeChild(toast);
            }, 500);
        }, 3000);
    }

    // --- 2. Tab Switching Logic ---
    tabs.forEach(tab => {
        tab.addEventListener('click', (e) => {
            // Update current type
            currentType = e.target.dataset.type;

            // Update tab visual state
            tabs.forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');

            // Show/Hide form containers
            formContainers.forEach(container => {
                if (container.id === `${currentType}-form`) {
                    container.classList.remove('hidden');
                    // Set/remove 'required' attribute on inputs for HTML5 validation
                    const optionalFields = ['wifi-pass', 'vcard-title', 'vcard-company', 'vcard-email', 'vcard-phone', 'vcard-cell', 'email-subject', 'email-body', 'sms-body', 'cal-location', 'cal-desc'];
                    container.querySelectorAll('input, textarea, select').forEach(input => {
                        if (optionalFields.includes(input.id)) {
                            input.required = false;
                        } else {
                            input.required = true;
                        }
                    });
                } else {
                    container.classList.add('hidden');
                    // Remove 'required' from hidden inputs to allow form submission
                    container.querySelectorAll('input, textarea').forEach(input => {
                        input.required = false;
                    });
                }
            });
        });
    });

    // --- 2. Form Submission & QR Generation ---
    qrForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const dataString = getdataString();

        if (dataString) {
            generateQRCode(dataString);
        }
    });

    // --- 3. Get Data String based on Type ---
    function getdataString() {
        try {
            switch (currentType) {
                case 'url':
                    const urlInput = document.getElementById('url-input');
                    if (!urlInput.checkValidity() || urlInput.value.trim() === '') {
                        throw new Error('Please enter a valid URL.');
                    }
                    let url = urlInput.value;
                    if (!url.startsWith('http://') && !url.startsWith('https://')) {
                        url = 'https://' + url;
                    }
                    return url;

                case 'text':
                    const textInput = document.getElementById('text-input');
                    if (textInput.value.trim() === '') {
                        throw new Error('Text field cannot be empty.');
                    }
                    return textInput.value;

                case 'wifi':
                    const ssid = document.getElementById('wifi-ssid').value;
                    if (ssid.trim() === '') {
                        throw new Error('Network Name (SSID) is required.');
                    }
                    const pass = document.getElementById('wifi-pass').value;
                    const enc = document.getElementById('wifi-enc').value;
                    return `WIFI:T:${enc};S:${ssid};P:${pass};;`;

                case 'vcard':
                    const name = document.getElementById('vcard-name').value;
                    if (name.trim() === '') {
                        throw new Error('Full Name is required for vCard.');
                    }
                    const title = document.getElementById('vcard-title').value;
                    const company = document.getElementById('vcard-company').value;
                    const email = document.getElementById('vcard-email').value;
                    const phone = document.getElementById('vcard-phone').value;
                    const cell = document.getElementById('vcard-cell').value;
                    const nameParts = name.split(' ');
                    const lastName = nameParts.pop() || '';
                    const firstName = nameParts.join(' ');
                    let vCardString = `BEGIN:VCARD\nVERSION:3.0\nN:${lastName};${firstName}\nFN:${name}`;
                    if (company) vCardString += `\nORG:${company}`;
                    if (title) vCardString += `\nTITLE:${title}`;
                    if (phone) vCardString += `\nTEL;TYPE=WORK,VOICE:${phone}`;
                    if (cell) vCardString += `\nTEL;TYPE=CELL,VOICE:${cell}`;
                    if (email) vCardString += `\nEMAIL:${email}`;
                    vCardString += `\nEND:VCARD`;
                    return vCardString;

                case 'email':
                    const emailToInput = document.getElementById('email-to');
                    if (!emailToInput.checkValidity() || emailToInput.value.trim() === '') {
                        throw new Error('Please enter a valid recipient email.');
                    }
                    const emailSub = document.getElementById('email-subject').value;
                    const emailBody = document.getElementById('email-body').value;
                    return `mailto:${emailToInput.value}?subject=${encodeURIComponent(emailSub)}&body=${encodeURIComponent(emailBody)}`;

                case 'sms':
                    const smsToInput = document.getElementById('sms-to');
                    if (smsToInput.value.trim() === '') {
                        throw new Error('Phone number is required.');
                    }
                    const smsBody = document.getElementById('sms-body').value;
                    return `smsto:${smsToInput.value}:${encodeURIComponent(smsBody)}`;

                case 'calendar':
                    const calTitle = document.getElementById('cal-title').value;
                    const calStart = document.getElementById('cal-start').value;
                    const calEnd = document.getElementById('cal-end').value;
                    if (!calTitle || !calStart || !calEnd) {
                        throw new Error('Event title, start time, and end time are required.');
                    }
                    if (new Date(calStart) >= new Date(calEnd)) {
                        throw new Error('End time must be after start time.');
                    }
                    const calDesc = document.getElementById('cal-desc').value;
                    const calLoc = document.getElementById('cal-location').value;
                    const formatICalDate = (isoDate) => isoDate.replace(/[-:]/g, "") + "00Z";
                    let vevent = [
                        'BEGIN:VEVENT',
                        `SUMMARY:${calTitle}`,
                        `DTSTART:${formatICalDate(calStart)}`,
                        `DTEND:${formatICalDate(calEnd)}`,
                    ];
                    if (calLoc) vevent.push(`LOCATION:${calLoc}`);
                    if (calDesc) vevent.push(`DESCRIPTION:${calDesc}`);
                    vevent.push('END:VEVENT');
                    return `BEGIN:VCALENDAR\nVERSION:2.0\n${vevent.join('\n')}\nEND:VCALENDAR`;

                default:
                     throw new Error('Invalid QR code type selected.');
            }
        } catch (error) {
            showToast(error.message, true);
            return null;
        }
    }

    // --- 4. Generate QR Code Visual ---
    function generateQRCode(text) {
        // Clear previous QR code
        qrCodeContainer.innerHTML = '';
        currentQRData = null; // Reset current data

        // Create new QR code
        try {
            qrCodeInstance = new QRCode(qrCodeContainer, {
                text: text,
                width: 256,
                height: 256,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.H // High correction level
            });

            // Store the data and show action buttons
            currentQRData = text;
            downloadBtn.classList.remove('hidden');
            saveBtn.classList.remove('hidden');

        } catch (error) {
            console.error("QR Code generation failed:", error);
            qrCodeContainer.innerHTML = '<span class="text-red-500 text-center">Error generating code. Input may be too long.</span>';
            downloadBtn.classList.add('hidden');
            saveBtn.classList.add('hidden');
        }
    }

    // --- 5. Action Buttons Logic ---

    // Save button
    saveBtn.addEventListener('click', () => {
        if (currentQRData) {
            addToHistory(currentType, currentQRData);
            // Optional: Give user feedback
            saveBtn.textContent = 'Saved!';
            setTimeout(() => { saveBtn.textContent = 'Save QR Code'; }, 1500);
        }
    });

    // History list buttons (Load/Delete)
    historyList.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) {
            const index = e.target.dataset.index;
            history.splice(index, 1);
            saveHistory();
            renderHistory();
        }
        if (e.target.classList.contains('load-btn')) {
            const index = e.target.dataset.index;
            const item = history[index];
            // This is a simple load, it just regenerates the QR code
            generateQRCode(item.data);
            // More complex loading could pre-fill the form, but that's a larger refactor
        }
    });

    // Download button
    downloadBtn.addEventListener('click', () => {
        if (!qrCodeInstance) return;

        // Find the generated <img> tag OR <canvas> tag
        const sourceImg = qrCodeContainer.querySelector('img');
        const sourceCanvas = qrCodeContainer.querySelector('canvas');

        let sourceElement = null;
        let sourceWidth = 0;
        let sourceHeight = 0;

        // The qrcode.js library generates both an img and a canvas.
        // We can use either, but the canvas is the original source.
        if (sourceCanvas) {
            sourceElement = sourceCanvas;
            sourceWidth = sourceCanvas.width;
            sourceHeight = sourceCanvas.height;
        } else if (sourceImg) {
            sourceElement = sourceImg;
            sourceWidth = sourceImg.width;
            sourceHeight = sourceImg.height;
        } else {
            console.error("Could not find QR code source.");
            return; // No QR code found
        }

        // --- Create a new canvas with a white frame (quiet zone) ---

        const frameSize = 20; // 20px white border on all sides
        const newCanvas = document.createElement('canvas');
        newCanvas.width = sourceWidth + (frameSize * 2);
        newCanvas.height = sourceHeight + (frameSize * 2);

        const ctx = newCanvas.getContext('2d');

        // 1. Fill the entire new canvas with white
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, newCanvas.width, newCanvas.height);

        // 2. Draw the existing QR code (from source canvas or img) onto the new canvas, offset by the frame
        ctx.drawImage(sourceElement, frameSize, frameSize, sourceWidth, sourceHeight);

        // 3. Create the download link from the new, framed canvas
        const link = document.createElement('a');
        link.href = newCanvas.toDataURL('image/png');
        link.download = 'qrcode.png';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    });

    // --- 6. Initial Setup ---
    // Trigger a click on the default tab to set the initial state
    document.querySelector('.tab-btn[data-type="url"]').click();
    loadHistory();
});