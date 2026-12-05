'use strict';

const records = ProtectStore.load();

const byId = id => document.getElementById(id);
const pageSize = 6;
const recordListBox = document.querySelector('#records-page .table-container');
const recordPagination = document.querySelector('#records-page .table-footer');
const categoriesByStatus = {
    'Active Supervision': 'Probation Supervision',
    'Absconding probationer': 'Probation Supervision',
    'Under Investigation': 'Probation Integration'
};
let currentPage = 1;
let currentView = 'active';

function fitRecordListAboveProfile() {
    const sidebarFooter = document.querySelector('.sidebar-footer');
    if (!sidebarFooter || window.matchMedia('(max-width: 650px)').matches) {
        recordListBox.style.maxHeight = '';
        recordListBox.style.overflowY = '';
        return;
    }

    const availableHeight = sidebarFooter.getBoundingClientRect().top -
        recordListBox.getBoundingClientRect().top -
        recordPagination.getBoundingClientRect().height -
        parseFloat(getComputedStyle(recordPagination).marginTop || '0') - 12;
    if (availableHeight > 0) {
        recordListBox.style.maxHeight = `${Math.floor(availableHeight)}px`;
        recordListBox.style.overflowY = 'auto';
    } else {
        recordListBox.style.maxHeight = '';
        recordListBox.style.overflowY = '';
    }
}

function formatDate(value) {
    return new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', {
        day: '2-digit', month: 'short', year: 'numeric'
    });
}

function filteredRecords() {
    const search = byId('search').value.trim().toLowerCase();
    const officer = byId('officer-filter').value;
    const status = byId('status-filter').value;
    const category = byId('category-filter').value;
    const list = records.filter(record => currentView === 'archived' ? record.archived : !record.archived);

    return list.filter(record => {
        const caseStatus = ProtectStore.caseStatus(record);
        const recordCategory = record.category || categoriesByStatus[caseStatus];
        const matchesCategory = !category || recordCategory === category;
        return matchesCategory &&
            `${record.client} ${record.docket || ''} ${record.caseId}`.toLowerCase().includes(search) &&
            (!officer || record.officer === officer) &&
            (!status || caseStatus === status);
    });
}

function recordIcon(paths) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    for (const pathData of paths) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathData);
        svg.append(path);
    }
    return svg;
}

function recordField(label, value, paths) {
    const td = document.createElement('td');
    td.className = 'record-detail-cell';
    td.setAttribute('role', 'cell');
    const heading = document.createElement('span');
    heading.className = 'record-field-label';
    heading.append(recordIcon(paths), document.createTextNode(label));
    const valueElement = document.createElement('span');
    valueElement.className = 'record-field-value';
    if (typeof value === 'string') valueElement.textContent = value || '\u2014';
    else valueElement.append(value);
    td.append(heading, valueElement);
    return td;
}

function showDetails(title, paragraphs) {
    byId('details-dialog').classList.remove('status-guide-dialog');
    byId('details-title').textContent = title;
    byId('details-content').replaceChildren(...paragraphs.map(text => {
        const p = document.createElement('p');
        p.textContent = text;
        return p;
    }));
    byId('details-dialog').showModal();
}

function showStatusGuide() {
    const statuses = [
        ['Absconding probationer', 'Difficult to contact or locate, and unresponsive or uncooperative during follow-ups.'],
        ['Active Supervision', 'Cooperates, communicates regularly, and submits daily reports.'],
        ['Under Investigation', 'Has yet to submit today’s report and is still being monitored.'],
        ['Terminated', 'The case has officially closed, and supervision or investigation has ended.']
    ];
    const dialog = byId('details-dialog');
    const list = document.createElement('ul');
    list.className = 'status-guide-list';

    for (const [status, description] of statuses) {
        const item = document.createElement('li');
        const dot = document.createElement('span');
        const text = document.createElement('p');
        const label = document.createElement('strong');

        dot.className = 'status-guide-dot';
        dot.setAttribute('aria-hidden', 'true');
        label.textContent = status;
        text.append(label, ` — ${description}`);
        item.append(dot, text);
        list.append(item);
    }

    dialog.classList.add('status-guide-dialog');
    byId('details-title').textContent = 'Case statuses';
    byId('details-content').replaceChildren(list);
    dialog.showModal();
}

function openRecord(record) {
    ProtectStore.save(records);
    window.location.href = `recordnames/recordnames.html?case=${encodeURIComponent(record.caseId)}`;
}

function render() {
    const officerFilter = byId('officer-filter');
    const selectedOfficer = officerFilter.value;
    const officers = [...new Set(records.map(record => record.officer).filter(Boolean))].sort();
    officerFilter.replaceChildren(new Option('All officers', ''),
        ...officers.map(officer => new Option(officer, officer)));
    officerFilter.value = officers.includes(selectedOfficer) ? selectedOfficer : '';

    const list = filteredRecords();
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    currentPage = Math.min(currentPage, pages);
    const start = (currentPage - 1) * pageSize;
    const tbody = byId('records-body');
    tbody.replaceChildren();

    list.slice(start, start + pageSize).forEach(record => {
        const row = document.createElement('tr');
        row.setAttribute('role', 'row');
        row.tabIndex = 0;
        row.setAttribute('aria-label', `Open record for ${record.client}`);
        row.addEventListener('click', () => openRecord(record));
        row.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openRecord(record);
            }
        });
        const clientCell = document.createElement('td');
        clientCell.className = 'record-client-cell';
        clientCell.setAttribute('role', 'cell');
        const avatar = document.createElement('span');
        avatar.className = 'record-avatar';
        avatar.setAttribute('aria-hidden', 'true');
        if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(record.profilePhoto)) {
            const photo = document.createElement('img');
            photo.src = record.profilePhoto;
            photo.alt = '';
            avatar.append(photo);
        } else {
            avatar.textContent = String(record.client || '')
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map(part => part[0])
                .join('')
                .toUpperCase();
        }
        const identity = document.createElement('div');
        identity.className = 'record-identity';
        const name = document.createElement('span');
        name.className = 'client-name';
        name.textContent = record.client;
        const id = document.createElement('span');
        id.className = 'case-id';
        id.textContent = record.docket || '\u2014';
        identity.append(name, id);
        clientCell.append(avatar, identity);
        const status = ProtectStore.caseStatus(record);
        let statusValue = '\u2014';
        if (status) {
            const badge = document.createElement('span');
            badge.className = `status status-${status.toLowerCase().replaceAll(' ', '-')}`;
            badge.textContent = status;
            statusValue = badge;
        }
        row.append(
            clientCell,
            recordField('Case Type', record.supervision, ['M3 6h7l2 2h9v11H3z', 'M3 9h18']),
            recordField('Assigned Officer', record.officer, [
                'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
                'M4 21c.3-4.2 3.4-7 8-7s7.7 2.8 8 7'
            ]),
            recordField('Case Status', statusValue, ['M3 12h4l3-7 4 14 3-7h4'])
        );
        tbody.append(row);
    });

    const archived = currentView === 'archived';
    const archivedCount = records.filter(record => record.archived).length;
    byId('active-count').textContent = records.length - archivedCount;
    byId('archived-count').textContent = archivedCount;
    byId('records-page').classList.toggle('archive-view', archived);

    const emptyState = byId('empty-state');
    emptyState.hidden = list.length > 0;
    byId('empty-state-message').textContent = archived && !archivedCount
        ? 'No archived cases yet.' : 'No matching records found.';
    byId('record-count').textContent = list.length
        ? `${start + 1}–${Math.min(start + pageSize, list.length)} of ${list.length}` : '0 records';
    byId('previous').disabled = currentPage === 1;
    byId('next').disabled = currentPage === pages;
    byId('page-buttons').replaceChildren();

    const firstPage = Math.max(1, Math.min(currentPage - 1, pages - 2));
    for (let page = firstPage; page <= Math.min(pages, firstPage + 2); page++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `button secondary page-button${page === currentPage ? ' active' : ''}`;
        button.textContent = page;
        button.setAttribute('aria-label', `Page ${page}`);
        if (page === currentPage) button.setAttribute('aria-current', 'page');
        button.addEventListener('click', () => { currentPage = page; render(); });
        byId('page-buttons').append(button);
    }

    window.ProtectSelects?.refreshAll();
    fitRecordListAboveProfile();
}

['search', 'officer-filter', 'status-filter', 'category-filter'].forEach(id => {
    byId(id).addEventListener(id === 'search' ? 'input' : 'change', () => {
        if (id === 'status-filter' && byId(id).value === 'Terminated' && currentView === 'active') {
            document.querySelector('[data-view="archived"]').click();
            return;
        }
        currentPage = 1;
        render();
    });
});

document.querySelectorAll('[data-view]').forEach(button => {
    button.addEventListener('click', () => {
        currentView = button.dataset.view;
        if (currentView === 'active' && byId('status-filter').value === 'Terminated') {
            byId('status-filter').value = '';
        }
        currentPage = 1;
        document.querySelectorAll('[data-view]').forEach(tab => {
            const selected = tab === button;
            tab.classList.toggle('active', selected);
            tab.setAttribute('aria-pressed', String(selected));
        });
        render();
    });
});

byId('previous').addEventListener('click', () => { currentPage--; render(); });
byId('status-guide').addEventListener('click', showStatusGuide);
byId('next').addEventListener('click', () => { currentPage++; render(); });
window.addEventListener('resize', fitRecordListAboveProfile);
window.addEventListener('load', fitRecordListAboveProfile);
const recordForm = byId('record-form');
const mobileInput = byId('mobile-contact');
const mobilePicker = window.intlTelInput(mobileInput, {
    initialCountry: 'ph',
    separateDialCode: true,
    validationNumberTypes: ['MOBILE', 'FIXED_LINE_OR_MOBILE']
});
const wizard = byId('record-wizard');
const wizardPanels = [...wizard.querySelectorAll('[data-record-step]')];
const wizardSteps = [...wizard.querySelectorAll('.wizard-steps li')];
const photoInput = byId('profile-photo');
const submitRecord = byId('wizard-submit');
const formError = byId('form-error');
const offenseInput = byId('offense');
const offenseControl = byId('offense-control');
const offenseToggle = byId('offense-toggle');
const offenseMenu = byId('offense-options');
const offenseValues = Array.from(byId('offense-options-source').options, option => option.value);
let recordStep = 0;
let profilePhoto = '';
let offenseMenuOpen = false;
let activeOffenseIndex = -1;
let visibleOffenseValues = [];
let suppressOffenseInput = false;

document.body.append(offenseMenu);

function closeOffenseMenu() {
    offenseMenuOpen = false;
    offenseMenu.hidden = true;
    offenseInput.setAttribute('aria-expanded', 'false');
    offenseToggle.setAttribute('aria-expanded', 'false');
    offenseToggle.setAttribute('aria-label', 'Show offense options');
    offenseInput.removeAttribute('aria-activedescendant');
    activeOffenseIndex = -1;
}

function positionOffenseMenu() {
    const rect = offenseInput.getBoundingClientRect();
    const maxHeight = Math.max(80, Math.min(280, window.innerHeight - 24));
    const width = Math.min(rect.width, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    offenseMenu.style.maxHeight = `${maxHeight}px`;
    offenseMenu.style.width = `${width}px`;

    const menuHeight = Math.min(offenseMenu.scrollHeight, maxHeight);
    const fitsBelow = rect.bottom + menuHeight + 8 <= window.innerHeight;
    const top = fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - menuHeight - 4);
    offenseMenu.dataset.placement = fitsBelow ? 'below' : 'above';
    offenseMenu.style.left = `${left}px`;
    offenseMenu.style.top = `${top}px`;
}

function renderOffenseOptions(query) {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const selectedValue = offenseInput.value.trim().toLocaleLowerCase();
    visibleOffenseValues = offenseValues
        .map((value, index) => ({ value, index }))
        .filter(option => option.value.toLocaleLowerCase().includes(normalizedQuery));

    const options = visibleOffenseValues.map(({ value, index }) => {
        const option = document.createElement('div');
        option.id = `offense-option-${index}`;
        option.className = 'app-select-option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', String(value.toLocaleLowerCase() === selectedValue));

        const checkmark = document.createElement('span');
        checkmark.className = 'app-select-check';
        checkmark.setAttribute('aria-hidden', 'true');
        checkmark.textContent = '\u2713';
        const label = document.createElement('span');
        label.textContent = value;
        option.append(checkmark, label);

        option.addEventListener('pointerdown', event => event.preventDefault());
        option.addEventListener('click', () => {
            closeOffenseMenu();
            offenseInput.value = value;
            suppressOffenseInput = true;
            offenseInput.dispatchEvent(new Event('input', { bubbles: true }));
            offenseInput.dispatchEvent(new Event('change', { bubbles: true }));
            suppressOffenseInput = false;
            offenseInput.focus({ preventScroll: true });
        });
        return option;
    });

    if (!options.length) {
        const emptyOption = document.createElement('div');
        emptyOption.className = 'app-select-option';
        emptyOption.setAttribute('role', 'option');
        emptyOption.setAttribute('aria-disabled', 'true');
        emptyOption.setAttribute('aria-selected', 'false');
        emptyOption.textContent = 'No matching offenses';
        options.push(emptyOption);
    }

    offenseMenu.replaceChildren(...options);
    offenseMenu.scrollTop = 0;
    offenseInput.removeAttribute('aria-activedescendant');
    activeOffenseIndex = -1;
}

function openOffenseMenu(query = offenseInput.value) {
    renderOffenseOptions(query);
    offenseMenu.hidden = false;
    offenseMenuOpen = true;
    offenseInput.setAttribute('aria-expanded', 'true');
    offenseToggle.setAttribute('aria-expanded', 'true');
    offenseToggle.setAttribute('aria-label', 'Hide offense options');
    positionOffenseMenu();
}

function moveActiveOffense(direction) {
    if (!visibleOffenseValues.length) return;
    activeOffenseIndex = activeOffenseIndex < 0
        ? (direction > 0 ? 0 : visibleOffenseValues.length - 1)
        : Math.max(0, Math.min(activeOffenseIndex + direction, visibleOffenseValues.length - 1));
    offenseMenu.querySelectorAll('[role="option"]').forEach(option => delete option.dataset.active);
    const option = byId(`offense-option-${visibleOffenseValues[activeOffenseIndex].index}`);
    option.dataset.active = 'true';
    offenseInput.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
}

function showRecordStep(step) {
    closeOffenseMenu();
    recordStep = step;
    wizard.classList.toggle('is-reviewing', step === 2);
    wizardPanels.forEach((panel, index) => { panel.hidden = index !== step; });
    wizardSteps.forEach((item, index) => {
        item.classList.toggle('is-complete', index < step);
        if (index === step) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
    });
    byId('back-button').hidden = step === 0;
    byId('back-button').textContent = 'Back';
    if (step === 1) byId('case-officer').value = window.ProtectCurrentUser?.email || 'Unassigned';
    submitRecord.textContent = step === 2 ? 'Create record' : 'Continue';
    byId('wizard-hint').textContent = [
        'Step 1 of 3 \u00b7 Next: add court and supervision details.',
        'Step 2 of 3 \u00b7 Next: review your entries.',
        recordAssignmentNote()
    ][step];
    formError.textContent = '';
    wizardPanels[step].querySelector('h2').focus();
}

function updatePhotoPreview() {
    const words = recordForm.elements.client.value.trim().split(/\s+/);
    const hasName = words.some(Boolean);
    byId('photo-initials').textContent = words.slice(0, 2).map(word => word.charAt(0)).join('').toUpperCase();
    byId('photo-initials').hidden = Boolean(profilePhoto) || !hasName;
    byId('photo-placeholder-icon').hidden = Boolean(profilePhoto) || hasName;
    const preview = byId('photo-preview');
    preview.hidden = !profilePhoto;
    if (profilePhoto) preview.src = profilePhoto;
    else preview.removeAttribute('src');
    byId('remove-photo').hidden = !profilePhoto;
}

function closeRecordWizard() {
    closeOffenseMenu();
    wizard.hidden = true;
    byId('records-page').hidden = false;
    recordForm.reset();
    mobilePicker.setNumber('');
    mobilePicker.setCountry('ph');
    byId('review-personal').replaceChildren();
    byId('review-case').replaceChildren();
    profilePhoto = '';
    submitRecord.disabled = false;
    updatePhotoPreview();
    byId('new-button').focus();
}

byId('new-button').addEventListener('click', () => {
    byId('records-page').hidden = true;
    wizard.hidden = false;
    showRecordStep(0);
    byId('new-title').focus();
});
byId('cancel-button').addEventListener('click', closeRecordWizard);
byId('back-button').addEventListener('click', () => showRecordStep(recordStep - 1));
offenseInput.addEventListener('focus', () => openOffenseMenu());
offenseInput.addEventListener('input', () => {
    if (!suppressOffenseInput) openOffenseMenu(offenseInput.value);
});
offenseInput.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!offenseMenuOpen) openOffenseMenu(offenseInput.value);
        moveActiveOffense(event.key === 'ArrowDown' ? 1 : -1);
    } else if ((event.key === 'Home' || event.key === 'End') && offenseMenuOpen && visibleOffenseValues.length) {
        event.preventDefault();
        activeOffenseIndex = event.key === 'Home' ? -1 : visibleOffenseValues.length;
        moveActiveOffense(event.key === 'Home' ? 1 : -1);
    } else if (event.key === 'Enter' && offenseMenuOpen && visibleOffenseValues.length) {
        event.preventDefault();
        const selectedIndex = activeOffenseIndex >= 0 ? activeOffenseIndex : 0;
        byId(`offense-option-${visibleOffenseValues[selectedIndex].index}`).click();
    } else if (event.key === 'Escape' && offenseMenuOpen) {
        event.preventDefault();
        closeOffenseMenu();
    } else if (event.key === 'Tab' && offenseMenuOpen) {
        closeOffenseMenu();
    }
});
offenseToggle.addEventListener('pointerdown', event => event.preventDefault());
offenseToggle.addEventListener('click', () => {
    if (offenseMenuOpen) {
        closeOffenseMenu();
        return;
    }
    offenseInput.focus({ preventScroll: true });
    openOffenseMenu('');
});
offenseControl.addEventListener('focusout', event => {
    if (!offenseControl.contains(event.relatedTarget) && !offenseMenu.contains(event.relatedTarget)) {
        closeOffenseMenu();
    }
});
document.addEventListener('pointerdown', event => {
    if (offenseMenuOpen && !offenseControl.contains(event.target) && !offenseMenu.contains(event.target)) {
        closeOffenseMenu();
    }
});
window.addEventListener('resize', closeOffenseMenu);
window.addEventListener('scroll', event => {
    if (offenseMenuOpen && !offenseMenu.contains(event.target)) closeOffenseMenu();
}, true);
recordForm.elements.client.addEventListener('input', updatePhotoPreview);
for (const key of ['start', 'end']) {
    const date = recordForm.elements[key];
    const status = recordForm.elements[`${key}Status`];
    date.addEventListener('input', () => { if (date.value) status.value = ''; });
    status.addEventListener('change', () => { if (status.value) date.value = ''; });
}
byId('upload-photo').addEventListener('click', () => photoInput.click());
byId('remove-photo').addEventListener('click', () => {
    photoInput.value = '';
    profilePhoto = '';
    submitRecord.disabled = false;
    formError.textContent = '';
    updatePhotoPreview();
    byId('upload-photo').focus();
});

photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    if (!file) return;
    formError.textContent = '';
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        photoInput.value = '';
        submitRecord.disabled = false;
        formError.textContent = 'Choose a JPG or PNG photo up to 5 MB.';
        return;
    }
    submitRecord.disabled = true;
    try {
        const bitmap = await createImageBitmap(file);
        try {
            if (photoInput.files[0] !== file) return;
            const canvas = document.createElement('canvas');
            const size = Math.min(bitmap.width, bitmap.height);
            canvas.width = canvas.height = Math.min(size, 256);
            canvas.getContext('2d').drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2,
                size, size, 0, 0, canvas.width, canvas.height);
            profilePhoto = canvas.toDataURL('image/jpeg', .85);
            updatePhotoPreview();
        } finally {
            bitmap.close();
        }
    } catch (error) {
        if (photoInput.files[0] === file) formError.textContent = 'This photo could not be opened. Choose another image.';
    } finally {
        if (photoInput.files[0] === file) {
            photoInput.value = '';
            submitRecord.disabled = false;
        }
    }
});

function recordAssignmentNote() {
    const officer = window.ProtectCurrentUser?.email;
    const assignment = officer ? `The new case will be assigned to ${officer}.` : 'The new case will be unassigned.';
    return `${assignment} Documents can be added after creation.`;
}

function reviewEntries(panel, record) {
    return [...panel.querySelectorAll('.wizard-grid label')].filter(label => label.control?.name).map(label => {
        const field = label.control;
        let value = record[field.name];
        if (field.name === 'contact' && value) {
            const digits = value.replace(/\D/g, '');
            value = digits.length > 4 ? `\u2022\u2022\u2022\u2022 \u2022\u2022\u2022 ${digits.slice(-4)}` : '\u2022\u2022\u2022\u2022';
        }
        if (field.type === 'date') value = value ? formatDate(value) : record[`${field.name}Status`];
        return [label.firstChild.textContent.trim(), value];
    });
}

function renderReviewEntries(list, entries) {
    list.replaceChildren(...entries.map(([label, value]) => {
        const group = document.createElement('div');
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value || '\u2014';
        group.append(term, detail);
        return group;
    }));
}

function reviewRecord(record) {
    const personal = reviewEntries(wizardPanels[0], record);
    personal.push(['Profile photo', record.profilePhoto ? 'Attached' : 'Not added \u00b7 Optional']);
    const caseDetails = reviewEntries(wizardPanels[1], record);
    caseDetails.splice(1, 0, ['Category', record.category]);
    caseDetails.push(['Supervising-in-Charge', record.officer]);
    renderReviewEntries(byId('review-personal'), personal);
    renderReviewEntries(byId('review-case'), caseDetails);
}

recordForm.addEventListener('submit', event => {
    event.preventDefault();
    closeOffenseMenu();
    if (submitRecord.disabled) return;
    formError.textContent = '';
    for (const field of wizardPanels[recordStep].querySelectorAll('input[name], select[name]')) {
        if (!field.reportValidity()) return;
        if (field.required && !field.value.trim()) {
            formError.textContent = `Enter a ${field.labels[0].firstChild.textContent.trim().toLowerCase()}.`;
            field.focus();
            return;
        }
    }

    const record = Object.fromEntries([...new FormData(recordForm)].map(([key, value]) => [key, value.trim()]));
    if (record.contact) {
        if (!/^[+\d\s().-]+$/.test(record.contact) || !mobilePicker.isValidNumber()) {
            if (recordStep !== 0) showRecordStep(0);
            formError.textContent = 'Enter a valid mobile number for the selected country.';
            mobileInput.focus();
            return;
        }
        record.contact = mobilePicker.getNumber();
    }
    if (record.docket) {
        const prefix = record.category === 'Probation Supervision' ? 'PS' : 'PI';
        record.docket = `${prefix}-${record.docket.replace(/^(?:PI|PS)\s*-\s*/i, '')}`;
    }
    record.status = '';
    record.officer = window.ProtectCurrentUser?.email || 'Unassigned';
    if (profilePhoto) record.profilePhoto = profilePhoto;

    if (recordStep < 2) {
        if (recordStep === 1) reviewRecord(record);
        showRecordStep(recordStep + 1);
        return;
    }
    record.caseId = crypto.randomUUID();
    record.createdAt = new Date().toISOString();
    if (!ProtectStore.save([record, ...records])) {
        formError.textContent = 'Unable to save this record in the browser tab. Remove the photo and try again, or check browser storage.';
        return;
    }
    records.unshift(record);
    closeRecordWizard();
    byId('search').value = '';
    byId('officer-filter').value = '';
    byId('status-filter').value = '';
    document.querySelector('[data-view="active"]').click();
});

byId('export-button').addEventListener('click', () => {
    const list = filteredRecords();
    const escapeCsv = value => {
        let text = String(value);
        if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replaceAll('"', '""')}"`;
    };
    const rows = [
        ['Client', 'Case ID', 'Supervision', 'Assigned officer', 'Case status'],
        ...list.map(record => [record.client, record.caseId, record.supervision, record.officer, ProtectStore.caseStatus(record)])
    ];
    const csv = rows.map(row => row.map(escapeCsv).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `protect-records-${currentView}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    byId('feedback').textContent = `Exported ${list.length} matching records.`;
});

document.querySelectorAll('[data-section]').forEach(button => {
    button.addEventListener('click', () => showDetails(button.dataset.section, [
        'This section has not been connected yet. Use Overview or Records to visit the available pages.'
    ]));
});

render();

window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    records.splice(0, records.length, ...ProtectStore.load());
    render();
});

// Open the case selected from the Documents page.
const url = new URL(window.location.href);
if (url.searchParams.get('deleted') === '1') {
    byId('feedback').textContent = 'Case deleted.';
    url.searchParams.delete('deleted');
    history.replaceState(history.state, '', url);
}
const requestedCase = url.searchParams.get('case');
if (requestedCase) {
    byId('search').value = requestedCase;
    currentPage = 1;
    render();
}
