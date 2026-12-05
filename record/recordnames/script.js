'use strict';

const byId = id => document.getElementById(id);
const records = ProtectStore.load();
const caseId = new URLSearchParams(location.search).get('case');
const client = caseId ? records.find(record => record.caseId === caseId) : records[0];
const overviewFields = [
    ['No.', 'number'], ['Name', 'client'], ['Docket No.', 'docket'],
    ['Court', 'court'], ['Criminal Case No.', 'criminalCase'], ['Offense', 'offense'],
    ['Rehab Type (OUT/IN)', 'rehab'], ['Complied', 'complied'], ['Address', 'area'],
    ['Occupation', 'occupation'], ['Educational Attainment', 'education'],
    ['Age', 'age'], ['Sex', 'sex'], ['Mobile Number', 'contact'], ['Remarks', 'remarks'],
    ['Supervising-in-Charge', 'officer']
];
const overviewGroups = [
    ['Personal Details', ['number', 'client', 'sex', 'age']],
    ['Court and Case Details', ['docket', 'court', 'criminalCase', 'offense']],
    ['Rehabilitation and Compliance', ['rehab', 'complied']],
    ['Other Information', ['area', 'occupation', 'education', 'contact', 'remarks', 'officer']]
];
const overviewLabels = new Map(overviewFields.map(([label, key]) => [key, label]));

function persist() {
    const saved = ProtectStore.save(records);
    byId('feedback').textContent = saved
        ? 'Changes saved for this browser tab.'
        : 'Updated on this page. Browser storage is unavailable; these changes cannot follow navigation.';
}

function historyEntry(date, title, detail) {
    const li = document.createElement('li');
    const time = document.createElement('time');
    time.textContent = date;
    const content = document.createElement('div');
    content.textContent = title;
    const small = document.createElement('small');
    small.textContent = detail;
    if (detail) content.append(small);
    li.append(time, content);
    return li;
}

function render() {
    document.title = `${client.client} | PROTECT`;
    byId('client-name').textContent = client.client;
    byId('upload-case').textContent = `${client.client} \u00b7 ${client.caseId}`;
    byId('upload-case-documents-title').textContent = `Documents for ${client.client}`;
    const avatar = byId('client-avatar');
    avatar.textContent = client.client.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase();
    if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(client.profilePhoto)) {
        const photo = document.createElement('img');
        photo.src = client.profilePhoto;
        photo.alt = '';
        avatar.replaceChildren(photo);
    }
    byId('archive-label').hidden = !client.archived;
    const archiveButton = byId('archive-button');
    archiveButton.textContent = client.archived ? 'Restore' : 'Terminate';
    archiveButton.title = client.archived ? 'Move this case to Active cases' : 'Move this case to Archived';
    const overviewCards = byId('overview-cards');
    overviewCards.replaceChildren();
    overviewGroups.forEach(([title, keys]) => {
        const card = document.createElement('section');
        card.className = 'overview-card';
        const heading = document.createElement('h3');
        heading.textContent = title;
        const fields = document.createElement('dl');
        fields.className = 'overview-fields';

        keys.forEach(key => {
            const label = document.createElement('dt');
            label.textContent = overviewLabels.get(key);
            const valueElement = document.createElement('dd');
            const value = key === 'number' ? records.indexOf(client) + 1 : client[key];
            valueElement.textContent = value === '' || value == null ? '\u2014' : value;
            fields.append(label, valueElement);
        });

        card.append(heading, fields);
        overviewCards.append(card);
    });
    const history = byId('history-list');
    history.replaceChildren();
    const entries = client.history || [];
    byId('history-empty').hidden = entries.length > 0;
    entries.slice(0, 5).forEach(entry => history.append(historyEntry(entry.date, entry.title, entry.detail)));
}

function addEvent(title, record = client) {
    record.history = record.history || [];
    record.history.unshift({
        date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Manila' }),
        title
    });
}

if (!client) {
    document.querySelector('.client-page').replaceChildren();
    const heading = document.createElement('h1');
    heading.textContent = 'Client record not found';
    const link = document.createElement('a');
    link.href = '../record.html';
    link.textContent = 'Return to Records';
    document.querySelector('.client-page').append(heading, link);
} else {
    client.lastViewed = Date.now();
    ProtectStore.save(records);

    const editFieldGroups = [
        ['edit-case-fields', [
            ['Name', 'client'], ['Docket No.', 'docket'], ['Court', 'court'],
            ['Criminal Case No.', 'criminalCase'], ['Offense', 'offense'],
            ['Rehab Type (OUT/IN)', 'rehab'], ['Completed', 'complied']
        ]],
        ['edit-personal-fields', [
            ['Age', 'age'], ['Sex', 'sex'], ['Address', 'area'],
            ['Occupation', 'occupation'], ['Educational Attainment', 'education'], ['Remarks', 'remarks']
        ]],
        ['edit-contact-fields', [
            ['Mobile Number', 'contact'], ['Supervising-in-Charge', 'officer']
        ]]
    ];
    const additionalFields = [
        ['Start', 'start'], ['End', 'end'], ['Category', 'category'],
        ['Supervision', 'supervision'], ['Case Status', 'status'],
        ['Date Received', 'received'], ['Date Granted', 'granted'], ['Term', 'term']
    ];
    const editForm = byId('edit-form');
    function appendEditField(container, [label, key]) {
        const wrapper = document.createElement('label');
        wrapper.textContent = label;
        const options = {
            rehab: ['', 'OUT', 'IN'],
            complied: ['', 'Yes', 'No'],
            category: ['', 'Probation Integration', 'Probation Supervision'],
            supervision: ['Probation', 'Parole'],
            status: ['', 'Absconding probationer', 'Active Supervision', 'Under Investigation']
        };
        if (['rehab', 'status'].includes(key) && client[key] && !options[key].includes(client[key])) {
            options[key].push(client[key]);
        }
        const input = document.createElement(options[key] ? 'select' : 'input');
        input.name = key;
        if (options[key]) {
            options[key].forEach(value => {
                const option = document.createElement('option');
                option.value = value;
                const emptyLabels = { status: 'No status', category: 'Select Category' };
                option.textContent = value || emptyLabels[key] || '\u2014';
                input.append(option);
            });
        } else {
            input.type = ['received', 'granted', 'start', 'end'].includes(key) ? 'date' : key === 'contact' ? 'tel' : 'text';
            input.maxLength = 160;
            input.placeholder = '\u2014';
            if (key === 'age') {
                input.type = 'number';
                input.min = '0';
                input.max = '130';
            }
        }
        input.required = key === 'client';
        input.readOnly = key === 'officer';
        wrapper.append(input);
        container.append(wrapper);
    }
    editFieldGroups.forEach(([containerId, fields]) => {
        fields.forEach(field => appendEditField(byId(containerId), field));
    });
    additionalFields.forEach(field => appendEditField(byId('edit-additional-fields'), field));
    const editFields = [...editFieldGroups.flatMap(([, fields]) => fields), ...additionalFields];
    editForm.querySelectorAll('.case-edit-section').forEach(section => {
        section.addEventListener('toggle', () => {
            if (!section.open) return;
            editForm.querySelectorAll('.case-edit-section').forEach(otherSection => {
                if (otherSection !== section) otherSection.open = false;
            });
        });
    });
    function closeEditor() {
        editForm.hidden = true;
        byId('client-header').hidden = false;
        byId('case-tabs').hidden = false;
        byId('case-content').hidden = false;
        byId('edit-button').focus();
    }
    byId('edit-button').addEventListener('click', () => {
        editFields.forEach(([, key]) => { editForm.elements.namedItem(key).value = client[key] ?? ''; });
        editForm.querySelectorAll('.case-edit-section').forEach((section, index) => {
            section.open = index === 0;
        });
        byId('edit-error').textContent = '';
        byId('client-header').hidden = true;
        byId('case-tabs').hidden = true;
        byId('case-content').hidden = true;
        editForm.hidden = false;
        byId('edit-title').focus();
    });
    byId('cancel-edit').addEventListener('click', closeEditor);
    editForm.addEventListener('invalid', event => {
        const details = event.target.closest('details');
        if (details) details.open = true;
    }, true);
    editForm.addEventListener('submit', event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        if (!String(values.get('client')).trim()) {
            byId('edit-error').textContent = 'Enter a client name.';
            return;
        }
        const updated = { ...client, history: [...(client.history || [])] };
        editFields.forEach(([, key]) => {
            const value = String(values.get(key)).trim();
            if (key === 'officer') return;
            updated[key] = value;
            if (value && ['start', 'end'].includes(key)) updated[`${key}Status`] = '';
        });
        addEvent('Case overview updated', updated);
        if (!ProtectStore.save(records.map(record => record === client ? updated : record))) {
            byId('edit-error').textContent = 'Browser storage is unavailable. Your changes could not be saved.';
            return;
        }
        Object.assign(client, updated);
        byId('feedback').textContent = 'Changes saved for this browser tab.';
        closeEditor();
        render();
    });
    byId('archive-button').addEventListener('click', () => {
        client.archived = !client.archived;
        addEvent(client.archived ? 'Case terminated' : 'Case restored');
        persist();
        render();
    });
    byId('delete-button').addEventListener('click', () => byId('confirm-dialog').showModal());
    byId('cancel-delete').addEventListener('click', () => byId('confirm-dialog').close());
    byId('confirm-delete').addEventListener('click', () => {
        const remaining = records.filter(record => record.caseId !== client.caseId);
        if (ProtectStore.save(remaining)) {
            const files = client.documents || [];
            Promise.allSettled(files.map(file => ProtectDocumentFiles.remove(file.id)))
                .then(() => { location.href = '../record.html?deleted=1'; });
        } else {
            byId('confirm-dialog').close();
            byId('feedback').textContent = 'Browser storage is unavailable. The case could not be deleted.';
        }
    });
    const tabs = document.querySelectorAll('[data-tab]');
    const fileInput = byId('document-file');
    const senderInput = byId('document-sender');
    const selection = byId('upload-selection');
    const fileList = byId('case-document-files');
    const uploadFileList = byId('upload-case-document-files');
    const fileSizes = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
    let selectedFile = null;
    function setCaseTab(view) {
        byId('overview-panel').hidden = view !== 'overview';
        byId('documents-panel').hidden = view !== 'documents';
        tabs.forEach(tab => {
            const selected = tab.dataset.tab === view;
            tab.classList.toggle('active', selected);
            tab.setAttribute('aria-pressed', String(selected));
        });
    }

    function openUpload() {
        const user = window.ProtectCurrentUser;
        senderInput.value = user?.user_metadata?.full_name || user?.email || '';
        setCaseTab('documents');
        byId('case-content').hidden = true;
        byId('upload-panel').hidden = false;
        byId('upload-title').focus();
    }

    function closeUpload() {
        clearDocument();
        byId('upload-panel').hidden = true;
        byId('client-header').hidden = false;
        byId('case-tabs').hidden = false;
        byId('case-content').hidden = false;
        byId('case-documents-title').focus();
    }

    tabs.forEach(button => {
        button.addEventListener('click', () => {
            if (button.dataset.tab === 'documents') openUpload();
            else {
                if (!byId('upload-panel').hidden) closeUpload();
                setCaseTab('overview');
                button.focus();
            }
        });
    });
    byId('open-upload').addEventListener('click', openUpload);
    byId('choose-document').addEventListener('click', () => fileInput.click());

    function updateFileSelection() {
        const hasFile = Boolean(selectedFile);
        byId('upload-formats').hidden = hasFile;
        byId('choose-document').hidden = hasFile;
        byId('selected-document').hidden = !hasFile;
        byId('attach-document').hidden = !hasFile;
    }

    function clearDocument() {
        selectedFile = null;
        fileInput.value = '';
        selection.textContent = '';
        updateFileSelection();
    }

    byId('remove-document').addEventListener('click', () => {
        clearDocument();
        byId('choose-document').focus();
    });

    fileInput.addEventListener('change', () => {
        const file = fileInput.files[0];
        if (!file) return;
        const extension = /\.(pdf|jpe?g|png)$/i.exec(file.name)?.[1].toUpperCase();
        if (!extension) {
            clearDocument();
            selection.textContent = 'Choose a PDF, JPG or PNG file.';
            return;
        }
        selectedFile = file;
        const type = extension === 'JPEG' ? 'JPG' : extension;
        let size = `${fileSizes.format(file.size)} B`;
        if (file.size >= 1024 ** 2) size = `${fileSizes.format(file.size / 1024 ** 2)} MB`;
        else if (file.size >= 1024) size = `${fileSizes.format(file.size / 1024)} KB`;
        byId('selected-document-name').textContent = file.name;
        byId('selected-document-details').textContent = `${type} \u00b7 ${size}`;
        selection.textContent = '';
        updateFileSelection();
        byId('remove-document').focus();
    });

    function renderDocuments() {
        const entries = client.documents || [];
        const lists = [
            [fileList, byId('case-documents-empty'), byId('case-document-status')],
            [uploadFileList, byId('upload-case-documents-empty'), byId('upload-case-document-status')]
        ];

        lists.forEach(([targetList, emptyMessage, statusMessage]) => {
            targetList.replaceChildren();
            entries.forEach(entry => {
                const item = document.createElement('li');
                const link = document.createElement('a');
                link.className = 'text-button';
                link.href = `../../document/document.html?file=${encodeURIComponent(entry.id)}`;
                link.textContent = entry.name;
                link.setAttribute('aria-label', `Open ${entry.name}`);
                item.append(link);
                targetList.append(item);
            });
            targetList.hidden = entries.length === 0;
            emptyMessage.hidden = entries.length > 0;
            statusMessage.textContent = '';
        });
        byId('document-total').textContent = entries.length;
    }

    const uploadButton = byId('attach-document');
    uploadButton.addEventListener('click', async () => {
        if (!selectedFile || uploadButton.disabled) return;
        const sender = senderInput.value.trim();
        senderInput.value = sender;
        if (!senderInput.reportValidity()) return;
        const file = selectedFile;
        const [type, size] = byId('selected-document-details').textContent.split(' \u00b7 ');
        let id;
        const controls = [uploadButton, senderInput, byId('remove-document')];
        controls.forEach(control => { control.disabled = true; });
        selection.textContent = 'Uploading…';
        try {
            id = await ProtectDocumentFiles.save(file);
            const entry = {
                id, name: file.name, sender, type, size, category: 'Case note', version: 1,
                updated: new Date().toISOString(), archived: false
            };
            const currentRecords = ProtectStore.load();
            const currentCase = currentRecords.find(record => record.caseId === client.caseId);
            if (!currentCase) throw new Error('Case unavailable');
            currentCase.documents = [entry, ...(currentCase.documents || [])];
            if (!ProtectStore.save(currentRecords)) throw new Error('Case could not be saved');
            client.documents = currentCase.documents;
        } catch {
            if (id !== undefined) ProtectDocumentFiles.remove(id).catch(() => {});
            selection.textContent = 'The document could not be saved. Try uploading it again.';
            return;
        } finally {
            controls.forEach(control => { control.disabled = false; });
        }
        closeUpload();
        location.href = `../../document/document.html?file=${encodeURIComponent(id)}`;
    });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        const latest = ProtectStore.load();
        const currentCase = latest.find(record => record.caseId === client.caseId);
        if (!currentCase) {
            location.reload();
            return;
        }
        Object.assign(client, currentCase);
        records.splice(0, records.length, ...latest.map(record => record === currentCase ? client : record));
        renderDocuments();
        render();
    });
    renderDocuments();
    render();
}
