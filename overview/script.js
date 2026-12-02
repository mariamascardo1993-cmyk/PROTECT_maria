const dialog = document.getElementById('details-dialog');
const date = document.getElementById('dashboard-date');
const manilaDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
});
const recordsAddedCount = document.getElementById('records-added-count');

date.value = manilaDate.format(new Date());

function renderRecordCount() {
    const selectedDate = date.value || manilaDate.format(new Date());
    const count = ProtectStore.recordsAddedByDate().get(selectedDate) || 0;

    recordsAddedCount.textContent = count;
}

date.addEventListener('change', renderRecordCount);
window.addEventListener('pageshow', renderRecordCount);
renderRecordCount();
