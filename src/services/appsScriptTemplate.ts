export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * MindSpace — Google Sheets Storage Backend (Google Apps Script)
 *
 * Setup:
 * 1. Create a new Google Sheet.
 * 2. Open Extensions > Apps Script.
 * 3. Paste this entire file into Code.gs and save.
 * 4. Run initializeMindSpaceSheets() once to create all 11 worksheets.
 * 5. Click Deploy > New deployment > Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone (or Anyone with the link)
 * 6. Copy the Web App URL and paste it into MindSpace Settings > Google Sheets.
 */

const SHEETS = [
  'BrainDump',
  'Tasks',
  'Subtasks',
  'Notes',
  'Ideas',
  'Projects',
  'ProjectLinks',
  'Reviews',
  'AIHistory',
  'Settings',
  'ActivityLog',
  'Goals',
  'Habits',
  'WorkLog'
];

function initializeMindSpaceSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  SHEETS.forEach(function(name) {
    let sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
      sheet.getRange(1, 1, 1, 4).setValues([['id', 'updatedAt', 'archived', 'payloadJson']]);
      sheet.setFrozenRows(1);
    }
  });
}

function doGet(e) {
  return jsonResponse({ ok: true, service: 'MindSpace Apps Script', sheets: SHEETS });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      initializeMindSpaceSheets();
      return jsonResponse({ ok: true, message: 'Connected to MindSpace Google Sheet' });
    }

    if (action === 'loadAll') {
      initializeMindSpaceSheets();
      const db = {};
      SHEETS.forEach(function(sheetName) {
        db[sheetName] = readSheetRecords(ss.getSheetByName(sheetName));
      });
      return jsonResponse({ ok: true, data: db });
    }

    if (action === 'upsert') {
      const sheet = ss.getSheetByName(body.sheet);
      if (!sheet) return jsonResponse({ ok: false, error: 'Unknown sheet: ' + body.sheet });
      upsertRecord(sheet, body.record);
      return jsonResponse({ ok: true });
    }

    if (action === 'delete') {
      const sheet = ss.getSheetByName(body.sheet);
      if (!sheet) return jsonResponse({ ok: false, error: 'Unknown sheet: ' + body.sheet });
      deleteRecord(sheet, body.id);
      return jsonResponse({ ok: true });
    }

    if (action === 'syncAll') {
      initializeMindSpaceSheets();
      const map = body.collections || {};
      Object.keys(map).forEach(function(sheetName) {
        const sheet = ss.getSheetByName(sheetName);
        if (sheet && Array.isArray(map[sheetName])) {
          replaceSheetRecords(sheet, map[sheetName]);
        }
      });
      return jsonResponse({ ok: true, syncedAt: new Date().toISOString() });
    }

    return jsonResponse({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function readSheetRecords(sheet) {
  if (!sheet) return [];
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  const records = [];
  for (let i = 0; i < values.length; i++) {
    const raw = values[i][3];
    if (raw) {
      try {
        records.push(JSON.parse(raw));
      } catch (e) {}
    }
  }
  return records;
}

function upsertRecord(sheet, record) {
  if (!record || !record.id) throw new Error('Record must include stable id');
  const lastRow = sheet.getLastRow();
  const rowData = [record.id, record.updatedAt || new Date().toISOString(), !!record.archived, JSON.stringify(record)];

  if (lastRow >= 2) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (ids[i][0] === record.id) {
        sheet.getRange(i + 2, 1, 1, 4).setValues([rowData]);
        return;
      }
    }
  }
  sheet.appendRow(rowData);
}

function deleteRecord(sheet, id) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return;
  const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i][0] === id) {
      sheet.deleteRow(i + 2);
    }
  }
}

function replaceSheetRecords(sheet, records) {
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, 4).clearContent();
  }
  if (!records.length) return;
  const rows = records.map(function(r) {
    return [r.id, r.updatedAt || new Date().toISOString(), !!r.archived, JSON.stringify(r)];
  });
  sheet.getRange(2, 1, rows.length, 4).setValues(rows);
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
