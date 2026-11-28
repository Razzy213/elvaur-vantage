import {
  generateSampleBankCSV,
  previewBankCSV,
  type CSVImportPreview,
} from '../core/csvImporter';
import { store } from '../core/store';
import { downloadFile, esc, today, uid } from '../core/utils';
import { openDrawer, closeDrawer } from './drawer';
import { moneyText } from './helpers';
import { showToast } from './toast';

const CATEGORIES = ['Home', 'Food', 'Transport', 'Shopping', 'Subscription', 'Salary', 'Business', 'Other'];

export function openBankCSVImportDrawer(onImported: () => void): void {
  let currentPreview: CSVImportPreview | null = null;
  let targetAccount = 'Personal';

  const renderDrawerContent = () => {
    const newRows = currentPreview ? currentPreview.rows.filter((r) => !r.duplicate) : [];

    const previewHtml = currentPreview
      ? `<div class="csv-meta-bar">
          <span>Detected: <strong>${esc(currentPreview.detectedColumns.date)}</strong> · <strong>${esc(
            currentPreview.detectedColumns.description
          )}</strong> · <strong>${esc(currentPreview.detectedColumns.amount)}</strong></span>
          <span>${newRows.length} new · ${currentPreview.duplicateCount} duplicate(s) skipped</span>
        </div>
        ${
          currentPreview.rows.length
            ? `<div class="csv-preview-wrap">
                <table class="data-table">
                  <thead>
                    <tr><th>Date</th><th>Description</th><th>Category</th><th>Amount</th></tr>
                  </thead>
                  <tbody>
                    ${currentPreview.rows
                      .map(
                        (r, idx) => `<tr class="${r.duplicate ? 'csv-dup-row' : ''}">
                          <td>${esc(r.date)}</td>
                          <td>
                            <div>${esc(r.description)}</div>
                            <small class="meta">${r.duplicate ? 'Duplicate — skipped' : r.type}</small>
                          </td>
                          <td>
                            <select class="csv-cat-select" data-row-idx="${idx}" ${r.duplicate ? 'disabled' : ''}>
                              ${CATEGORIES.map(
                                (c) => `<option ${r.category === c ? 'selected' : ''}>${c}</option>`
                              ).join('')}
                            </select>
                          </td>
                          <td class="${r.type === 'Income' ? 'positive' : ''}">
                            ${r.type === 'Income' ? '+' : '-'}${moneyText(r.amount, 2)}
                          </td>
                        </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>
              <div class="button-row" style="margin-top:16px">
                <button type="button" class="button primary" id="csvCommitBtn" ${
                  newRows.length === 0 ? 'disabled' : ''
                }>Import ${newRows.length} transaction${newRows.length === 1 ? '' : 's'}</button>
                <button type="button" class="button" id="csvResetBtn">Choose another file</button>
              </div>`
            : '<p class="quiet-empty">No valid dated transactions were detected in this file. Check that it has Date, Description, and Amount columns.</p>'
        }`
      : '';

    openDrawer(
      'Bank CSV Importer',
      `<h2>Import bank statements.</h2>
      <p>Supports European & international exports (N26, Revolut, Sparkasse, Wise, ING, generic CSV). Automatically detects comma/semicolon delimiters, localized decimals (<code>-64,80</code> or <code>-64.80</code>), assigns categories, and deduplicates repeat imports.</p>
      <div class="form">
        <label>Target account
          <select id="csvTargetAccount">
            ${['Personal', 'Business', 'Household']
              .map((a) => `<option ${targetAccount === a ? 'selected' : ''}>${a}</option>`)
              .join('')}
          </select>
        </label>
        <div id="csvDropzone" class="csv-dropzone" tabindex="0">
          <strong>Drop a bank CSV file here</strong>
          <span class="meta">or click to browse · processed 100% locally in your browser</span>
          <input id="csvFileInput" type="file" accept=".csv,.txt,text/csv" hidden>
        </div>
        <div class="button-row" style="margin-top:0">
          <button type="button" class="button" id="csvLoadSampleBtn">Preview sample statement</button>
          <button type="button" class="button" id="csvDownloadSampleBtn">Download sample .csv</button>
        </div>
      </div>
      ${previewHtml}`
    );

    const accSel = document.getElementById('csvTargetAccount') as HTMLSelectElement | null;
    if (accSel) {
      accSel.onchange = () => {
        targetAccount = accSel.value;
      };
    }

    const processCSVText = (text: string) => {
      currentPreview = previewBankCSV(text, store.getRecords('transactions'));
      renderDrawerContent();
    };

    const dropzone = document.getElementById('csvDropzone');
    const fileInput = document.getElementById('csvFileInput') as HTMLInputElement | null;

    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone?.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) processCSVText(await file.text());
    });

    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (file) processCSVText(await file.text());
    });

    document.getElementById('csvLoadSampleBtn')?.addEventListener('click', () => {
      processCSVText(generateSampleBankCSV());
    });

    document.getElementById('csvDownloadSampleBtn')?.addEventListener('click', () => {
      downloadFile('sample-bank-statement.csv', generateSampleBankCSV(), 'text/csv;charset=utf-8');
      showToast('Sample bank CSV downloaded');
    });

    document.querySelectorAll<HTMLSelectElement>('.csv-cat-select').forEach((sel) => {
      sel.onchange = () => {
        const idx = Number(sel.dataset.rowIdx);
        if (currentPreview && currentPreview.rows[idx]) {
          currentPreview.rows[idx].category = sel.value;
        }
      };
    });

    document.getElementById('csvResetBtn')?.addEventListener('click', () => {
      currentPreview = null;
      renderDrawerContent();
    });

    document.getElementById('csvCommitBtn')?.addEventListener('click', async () => {
      if (!currentPreview) return;
      const toImport = currentPreview.rows.filter((r) => !r.duplicate);
      if (!toImport.length) return;

      const list = store.getRecords('transactions');
      for (const row of toImport) {
        list.unshift({
          id: uid(),
          done: false,
          created: today(),
          values: {
            Description: row.description,
            Type: row.type,
            Amount: row.amount,
            Date: row.date,
            Category: row.category,
            Account: targetAccount,
            Notes: 'Imported from Bank CSV',
          },
        });
      }

      store.earnXP(`csv-import-${today()}`);
      await store.persistNow();
      closeDrawer();
      onImported();
      showToast(
        `Imported ${toImport.length} transaction(s) into ${targetAccount}${
          currentPreview.duplicateCount ? ` · ${currentPreview.duplicateCount} duplicate(s) skipped` : ''
        }`
      );
    });
  };

  renderDrawerContent();
}
