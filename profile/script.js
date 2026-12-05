'use strict';

const profileRoleLabels = {
    officer: 'Officer',
    supervisor: 'Supervisor',
    administrator: 'Administrator',
    mobile_walk_ins: 'Mobile walk-ins'
};

function renderWorkspaceSummary() {
    const records = window.ProtectStore.load();
    const archivedRecords = records.filter(record => Boolean(record.archived));
    const documentCount = records.reduce((count, record) =>
        count + (Array.isArray(record.documents) ? record.documents.length : 0), 0);

    document.getElementById('profile-document-count').textContent = documentCount;
    document.getElementById('profile-active-count').textContent =
        records.length - archivedRecords.length;
    document.getElementById('profile-archived-count').textContent = archivedRecords.length;
}

function renderAccountStatus() {
    const profile = window.ProtectCurrentProfile;
    if (!window.ProtectCurrentUser) return;

    const role = profileRoleLabels[profile?.role] || profile?.role || 'Role not assigned';
    const profileInactive = profile?.is_active === false;
    document.querySelector('[data-account-role]').textContent = role;
    document.getElementById('role-permissions').textContent = profile?.role
        ? `${role}${profileInactive ? ' (inactive)' : ''}`
        : 'Role not assigned';

    const accountAccess = document.getElementById('account-access');
    accountAccess.textContent = profileInactive ? 'Profile inactive' : 'Signed in';
    accountAccess.classList.toggle('is-inactive', profileInactive);
    document.getElementById('profile-session-security').textContent = 'Authenticated';
}

function profileImageSource(user) {
    if (user?.id) {
        try {
            const savedPicture = localStorage.getItem(`protect-profile-picture:${user.id}`);
            if (savedPicture?.length <= 180000 &&
                /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(savedPicture)) return savedPicture;
        } catch (error) {
            console.error('Unable to read the saved profile picture.', error);
        }
    }

    const metadata = user?.user_metadata || {};
    const candidate = metadata.avatar_url || metadata.picture || metadata.photo_url;
    if (typeof candidate !== 'string' || !candidate.trim()) return null;
    if (candidate.length <= 180000 &&
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(candidate)) return candidate;

    try {
        const url = new URL(candidate, location.origin);
        return url.protocol === 'https:' || url.origin === location.origin ? url.href : null;
    } catch {
        return null;
    }
}

function renderProfilePicture() {
    const user = window.ProtectCurrentUser;
    if (!user) return;

    const image = document.querySelector('[data-profile-picture]');
    const placeholder = document.querySelector('[data-profile-picture-placeholder]');
    const button = document.querySelector('[data-profile-picture-button]');
    const source = profileImageSource(user);
    image.toggleAttribute('hidden', !source);
    placeholder.toggleAttribute('hidden', Boolean(source));
    button.setAttribute('aria-label', source ? 'Change profile picture' : 'Add profile picture');
    if (source) image.src = source;
    else image.removeAttribute('src');
}

async function resizeProfilePicture(file) {
    const bitmap = await createImageBitmap(file);
    try {
        const canvas = document.createElement('canvas');
        const side = 256;
        canvas.width = canvas.height = side;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image processing is unavailable.');

        context.fillStyle = '#fff6f2';
        context.fillRect(0, 0, side, side);
        const scale = Math.min(side / bitmap.width, side / bitmap.height);
        const width = bitmap.width * scale;
        const height = bitmap.height * scale;
        context.drawImage(bitmap, (side - width) / 2, (side - height) / 2, width, height);
        return canvas.toDataURL('image/jpeg', 0.85);
    } finally {
        bitmap.close();
    }
}

function updateSidebarPicture(source) {
    const avatar = document.querySelector('.sidebar-avatar');
    if (!avatar) return;

    avatar.replaceChildren();
    const image = document.createElement('img');
    image.src = source;
    image.alt = '';
    image.classList.add('is-loaded');
    avatar.append(image);
}

const profilePictureButton = document.querySelector('[data-profile-picture-button]');
const profilePictureInput = document.getElementById('profile-picture-input');
const profilePictureStatus = document.querySelector('[data-profile-picture-status]');
const profilePictureError = document.querySelector('[data-profile-picture-error]');

profilePictureButton.addEventListener('click', () => profilePictureInput.click());
profilePictureInput.addEventListener('change', async () => {
    const file = profilePictureInput.files[0];
    if (!file) return;

    profilePictureError.textContent = '';
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
        profilePictureInput.value = '';
        profilePictureError.textContent = 'Choose a JPG or PNG picture up to 5 MB.';
        return;
    }

    profilePictureButton.disabled = true;
    profilePictureStatus.textContent = 'Preparing picture…';
    try {
        const avatarUrl = await resizeProfilePicture(file);
        const user = window.ProtectCurrentUser;
        if (!user?.id) throw new Error('The signed-in account is unavailable.');
        localStorage.setItem(`protect-profile-picture:${user.id}`, avatarUrl);
        renderProfilePicture();
        updateSidebarPicture(avatarUrl);
        profilePictureStatus.textContent = 'Picture saved in this browser.';
    } catch (error) {
        console.error('Unable to update the profile picture.', error);
        profilePictureStatus.textContent = 'Click the picture to add or change it.';
        profilePictureError.textContent = 'Could not save this picture. Please try again.';
    } finally {
        profilePictureInput.value = '';
        profilePictureButton.disabled = false;
    }
});

renderWorkspaceSummary();
window.addEventListener('protect-auth-ready', () => {
    renderAccountStatus();
    renderProfilePicture();
});
if (window.ProtectCurrentUser) {
    renderAccountStatus();
    renderProfilePicture();
}
window.addEventListener('pageshow', event => {
    if (event.persisted) renderWorkspaceSummary();
});
