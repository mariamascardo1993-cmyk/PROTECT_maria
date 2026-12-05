'use strict';

const analyticsDate = document.getElementById('analytics-date');
const statsGrid = document.querySelector('.stats-grid');
const chartGrid = document.querySelector('.chart-grid');
const manilaDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
});
const today = () => manilaDate.format(new Date());
const analyticsSyncStatus = document.getElementById('analytics-sync-status');

analyticsDate.value = today();
analyticsDate.addEventListener('change', () => {
    if (!analyticsDate.value) analyticsDate.value = today();
    renderAnalytics();
});

function svgElement(name, attributes, label = '') {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (label) element.textContent = label;
    return element;
}

function dateInManila(value) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) ? manilaDate.format(timestamp) : '';
}

function getDailyActivity(date) {
    const records = ProtectStore.load();
    const recordCount = ProtectStore.recordsAddedByDate().get(date) || 0;
    const documentCount = records.reduce((count, record) => count + (record.documents || []).filter(file =>
        dateInManila(file.updated) === date
    ).length, 0);
    const walkInCount = ProtectVisits.load().filter(visit =>
        visit.date === date && visit.purpose !== 'Case registration'
    ).length;

    return { date, records: recordCount, documents: documentCount, walkIns: walkInCount };
}

function renderActivityChart(activity) {
    const chart = document.getElementById('activity-chart');
    const values = [
        ['records', activity.records],
        ['documents', activity.documents],
        ['walkins', activity.walkIns]
    ];
    const maximum = Math.max(...values.map(([, count]) => count));
    const axisMaximum = maximum === 0 ? 100 : Math.max(5, Math.ceil(maximum / 5) * 5);
    const left = 72;
    const right = 578;
    const top = 11;
    const bottom = 99;
    const height = bottom - top;
    chart.replaceChildren();
    chart.setAttribute('aria-label',
        `Daily records, documents, and walk-ins for ${activity.date}: ${activity.records}, ${activity.documents}, ${activity.walkIns}`);

    for (let tick = 0; tick <= 5; tick++) {
        const y = bottom - height * tick / 5;
        const value = Math.round(axisMaximum * tick / 5);
        chart.append(
            svgElement('line', {
                x1: left, x2: right, y1: y, y2: y, class: 'activity-grid-line'
            }),
            svgElement('text', {
                x: left - 10, y: y + 4, 'text-anchor': 'end', class: 'activity-axis-label'
            }, String(value))
        );
    }

    chart.append(
        svgElement('line', { x1: left, x2: left, y1: top, y2: bottom, class: 'activity-axis-line' }),
        svgElement('line', { x1: left, x2: right, y1: bottom, y2: bottom, class: 'activity-axis-line' })
    );

    const centers = [245, 325, 405];
    values.forEach(([category, count], index) => {
        if (!count) return;
        const barHeight = Math.max(2, height * count / axisMaximum);
        const y = bottom - barHeight;
        chart.append(
            svgElement('rect', {
                x: centers[index] - 18, y, width: 36, height: barHeight,
                rx: 2, class: `activity-bar-${category}`
            }),
            svgElement('text', {
                x: centers[index], y: Math.max(top - 3, y - 6),
                'text-anchor': 'middle', class: 'activity-axis-label'
            }, String(count))
        );
    });

    chart.append(svgElement('text', {
        x: (left + right) / 2, y: 137, 'text-anchor': 'middle', class: 'activity-date-label'
    }, activity.date));
}

function renderDailyActivity(date) {
    const activity = getDailyActivity(date);
    const { records, documents, walkIns } = activity;
    const total = records + documents + walkIns;
    document.getElementById('daily-activity-total').textContent = total
        ? `${records} records · ${documents} documents · ${walkIns} walk-ins`
        : 'No activity recorded for this date.';
    renderActivityChart(activity);

    const row = document.createElement('tr');
    [date, records, documents, walkIns].forEach(value => {
        row.insertCell().textContent = value;
    });
    document.getElementById('daily-activity-dates').replaceChildren(row);
}

function renderCaseSummary(date) {
    const records = ProtectStore.load().filter(record => ProtectStore.recordDate(record) === date);
    const statusKeys = new Map([
        ['Active Supervision', 'active'],
        ['Terminated', 'terminated'],
        ['Absconding probationer', 'absconding']
    ]);
    const counts = { active: 0, terminated: 0, absconding: 0, closed: 0 };
    let probation = 0;
    let parole = 0;
    for (const record of records) {
        if (record.archived) counts.closed++;
        else {
            const key = statusKeys.get(ProtectStore.caseStatus(record));
            if (key) counts[key]++;
        }
        if (record.supervision === 'Probation') probation++;
        if (record.supervision === 'Parole') parole++;
    }

    const total = records.length;
    const classifiedTotal = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const activeShare = total ? counts.active / total * 100 : 0;
    document.getElementById('active-total').textContent = counts.active;
    document.getElementById('active-share-description').textContent = total
        ? `${counts.active} of ${total} cases · ${activeShare.toFixed(1)}%`
        : 'No cases recorded';
    document.getElementById('absconding-total').textContent = counts.absconding;
    document.getElementById('terminated-total').textContent = counts.terminated;
    document.getElementById('closed-total').textContent = counts.closed;
    document.getElementById('case-total').textContent = classifiedTotal === total
        ? `${total} total ${total === 1 ? 'case' : 'cases'}`
        : `${classifiedTotal} of ${total} cases categorized`;
    document.getElementById('supervision-breakdown').textContent = `Probation ${probation} · Parole ${parole}`;
    const bar = document.getElementById('case-status-bar');
    bar.replaceChildren();
    for (const [status, count] of Object.entries(counts)) {
        const legend = document.getElementById(`${status}-legend`);
        if (legend) legend.textContent = count;
        if (count === 0) continue;
        const segment = document.createElement('span');
        segment.className = `${status}-segment`;
        segment.style.flexGrow = count;
        bar.append(segment);
    }
}

function fitAnalyticsAboveProfile() {
    const sidebarFooter = document.querySelector('.sidebar-footer');
    if (!sidebarFooter || window.matchMedia('(max-width: 1120px)').matches) {
        statsGrid.style.height = '';
        statsGrid.classList.remove('profile-height-limited');
        return;
    }

    const statsRect = statsGrid.getBoundingClientRect();
    const chartRect = chartGrid.getBoundingClientRect();
    const gap = chartRect.top - statsRect.bottom;
    const availableHeight = sidebarFooter.getBoundingClientRect().top -
        statsRect.top - gap - chartRect.height - 12;
    if (availableHeight > 80) {
        statsGrid.style.height = `${Math.floor(availableHeight)}px`;
        statsGrid.classList.add('profile-height-limited');
    } else {
        statsGrid.style.height = '';
        statsGrid.classList.remove('profile-height-limited');
    }
}

function renderAnalytics() {
    const date = analyticsDate.value || today();
    renderCaseSummary(date);
    renderDailyActivity(date);
    fitAnalyticsAboveProfile();
}

window.addEventListener('pageshow', renderAnalytics);
window.addEventListener('resize', fitAnalyticsAboveProfile);
window.addEventListener('scroll', fitAnalyticsAboveProfile, { passive: true });
window.addEventListener('load', fitAnalyticsAboveProfile);
ProtectVisits.watch(renderAnalytics, analyticsSyncStatus);
renderAnalytics();
