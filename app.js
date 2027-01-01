// Tabs and the NHS England isolation prioritisation tool. No data leaves the page.
(function () {
    'use strict';

    // --- Tabs ---
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));

    function selectTab(tab, focus) {
        tabs.forEach(t => {
            const on = t === tab;
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.tabIndex = on ? 0 : -1;
            document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
        });
        if (focus) tab.focus();
        try { history.replaceState(null, '', '#' + tab.getAttribute('aria-controls')); } catch (e) { /* ignore */ }
    }

    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectTab(tab, false));
        tab.addEventListener('keydown', e => {
            let next = null;
            if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
            if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
            if (e.key === 'Home') next = tabs[0];
            if (e.key === 'End') next = tabs[tabs.length - 1];
            if (next) { e.preventDefault(); selectTab(next, true); }
        });
    });

    const fromHash = tabs.find(t => '#' + t.getAttribute('aria-controls') === location.hash);
    if (fromHash) selectTab(fromHash, false);

    // Links that open another tab
    document.querySelectorAll('.tab-link').forEach(a => {
        a.addEventListener('click', e => {
            const t = document.getElementById(a.dataset.tab);
            if (t) { e.preventDefault(); selectTab(t, true); window.scrollTo(0, 0); }
        });
    });

    // --- NHS England isolation prioritisation tool (v1.0, Oct 2024) ---
    const LEVELS = ['Very low', 'Low', 'Moderate', 'High', 'Very high'];
    // The tool's published risk scoring matrix: rows = probability, columns = impact
    const MATRIX = [
        ['Very low', 'Low', 'Low', 'Moderate', 'Moderate'],
        ['Low', 'Low', 'Moderate', 'Moderate', 'Moderate'],
        ['Low', 'Moderate', 'Moderate', 'High', 'High'],
        ['Moderate', 'Moderate', 'High', 'High', 'Very high'],
        ['Moderate', 'High', 'High', 'Very high', 'Very high']
    ];

    // Impact questions and the "consider" prompts from NHS England's step-by-step guide
    const IMPACT_Q = {
        severe: {
            text: 'Will disease following exposure be severe in the patient population?',
            consider: ['Whether exposed patients who become infected or colonised will become ill, and how ill.',
                'Whether some could die.', 'The level and type of care infected patients would need.']
        },
        wider: {
            text: 'Are a significant number of the wider patient population susceptible or at risk?',
            consider: ['The types of care provided on this site.', 'How likely direct or indirect spread across the site is.',
                'Patient groups at increased risk.', 'How many cases there could be if it spreads.']
        },
        service: {
            text: 'Will this pathogen have a negative impact on current service provision and expected future capacity?',
            consider: ['Seasonal infection, or an expected rise in other infections.', 'Cases already on site.',
                'Whether more cases would disrupt routine care.', 'Whether there is enough isolation capacity.']
        },
        controls: {
            text: 'Are effective treatment and controls in place or possible?',
            consider: ['Effective treatment and vaccination.', 'Engineering controls such as ventilation, and PPE.',
                'NIPCM measures such as enhanced cleaning.']
        }
    };
    // Decision tree transcribed from the tool's own formulas (Isolation Tool sheet, cells B18 to C22).
    // Each node names a question; yes/no lead to another node or to an impact level.
    const IMPACT_TREE = {
        q: 'severe',
        yes: { q: 'wider',
            yes: { q: 'service',
                yes: { q: 'controls', yes: 'High', no: 'Very high' },
                no: { q: 'controls', yes: 'Moderate', no: 'High' } },
            no: { q: 'controls', yes: 'Low', no: 'Moderate' } },
        no: { q: 'service',
            yes: { q: 'controls', yes: 'Low', no: 'Moderate' },
            no: { q: 'controls', yes: 'Very low', no: 'Low' } }
    };

    const qs = Array.from(document.querySelectorAll('#prob-qs > li'));
    const probOut = document.getElementById('prob-out');
    const impList = document.getElementById('imp-qs');
    const impOut = document.getElementById('imp-out');
    const riskOut = document.getElementById('risk-out');
    const matrixCells = document.querySelectorAll('#matrix tbody tr');
    const answers = new Array(qs.length).fill(null);
    let impAnswers = [];
    let probability = null;

    function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    }

    function renderImpact() {
        impList.textContent = '';
        let node = IMPACT_TREE;
        let level = null;
        for (let i = 0; ; i++) {
            const q = IMPACT_Q[node.q];
            const li = el('li');
            li.appendChild(el('span', null, q.text));
            const yn = el('span', 'yn');
            ['yes', 'no'].forEach(a => {
                const b = el('button', null, a === 'yes' ? 'Yes' : 'No');
                b.type = 'button';
                b.dataset.a = a;
                b.setAttribute('aria-pressed', impAnswers[i] === a ? 'true' : 'false');
                b.addEventListener('click', () => {
                    impAnswers = impAnswers.slice(0, i);
                    impAnswers[i] = a;
                    render();
                    const again = impList.querySelectorAll('li')[i];
                    if (again) { const btn = again.querySelector('button[data-a="' + a + '"]'); if (btn) btn.focus(); }
                });
                yn.appendChild(b);
            });
            li.appendChild(yn);
            const d = el('details', 'consider');
            d.appendChild(el('summary', null, 'Consider'));
            const ul = el('ul');
            q.consider.forEach(c => ul.appendChild(el('li', null, c)));
            d.appendChild(ul);
            li.appendChild(d);
            impList.appendChild(li);

            const a = impAnswers[i];
            if (!a) break;
            const next = node[a];
            if (typeof next === 'string') { level = next; break; }
            node = next;
        }
        impOut.textContent = level || 'not yet answered';
        return level;
    }

    function render() {
        // Probability: stop at the first "No"
        probability = null;
        let stopped = false;
        qs.forEach((li, i) => {
            const enabled = !stopped && (i === 0 || answers[i - 1] === 'yes');
            li.classList.toggle('disabled', !enabled);
            li.querySelectorAll('.yn button').forEach(b => {
                b.disabled = !enabled;
                b.setAttribute('aria-pressed', enabled && answers[i] === b.dataset.a ? 'true' : 'false');
            });
            if (!enabled) answers[i] = null;
            if (enabled && answers[i] === 'no') { probability = li.dataset.no; stopped = true; }
            if (enabled && answers[i] === 'yes' && li.dataset.yes) probability = li.dataset.yes;
        });
        probOut.textContent = probability || 'not yet answered';

        const impact = renderImpact();
        matrixCells.forEach(tr => tr.querySelectorAll('td').forEach(td => td.classList.remove('hit')));
        if (probability && impact) {
            const r = LEVELS.indexOf(probability);
            const c = LEVELS.indexOf(impact);
            const shown = MATRIX[r][c];
            // The NHS spreadsheet's formula reads the matrix with impact as rows (as ECDC's
            // source matrix does), so it gives a different answer in the two asymmetric cells.
            const sheet = MATRIX[c][r];
            riskOut.textContent = shown === sheet ? shown
                : shown + ' on the published matrix; the NHS spreadsheet shows ' + sheet + '. Discuss with IPC.';
            matrixCells[r].querySelectorAll('td')[c].classList.add('hit');
        } else {
            riskOut.textContent = 'answer both parts';
        }
    }

    qs.forEach((li, i) => {
        li.querySelectorAll('.yn button').forEach(b => {
            b.addEventListener('click', () => {
                answers[i] = b.dataset.a;
                for (let j = i + 1; j < answers.length; j++) answers[j] = null;
                render();
            });
        });
    });
    document.getElementById('reset').addEventListener('click', () => {
        answers.fill(null);
        impAnswers = [];
        render();
    });
    render();
})();
