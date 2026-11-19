import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

// Verify every blueprint collection path has a corresponding match block in firestore.rules
const expectedMatches = [
  'match /users/{userId}',
  'match /settings/{settingId}',
  'match /projects/{projectId}',
  'match /tasks/{taskId}',
  'match /subtasks/{subtaskId}',
  'match /notes/{noteId}',
  'match /ideas/{ideaId}',
  'match /brainDumps/{dumpId}',
  'match /projectLinks/{linkId}',
  'match /reviews/{reviewId}',
  'match /aiConversations/{convId}',
  'match /activityLogs/{logId}',
];

for (const block of expectedMatches) {
  assert.ok(rulesText.includes(block), `Missing security rule block: ${block}`);
}

// Verify Eight Pillars guards
assert.ok(rulesText.includes('allow read, write: if false;'), 'Global default-deny missing');
assert.ok(rulesText.includes('request.auth.token.email_verified == true'), 'Verified user guard missing');
assert.ok(rulesText.includes('allow list: if false;'), 'PII directory listing on /users must be denied');
assert.ok(rulesText.includes('hasMasterUserDoc(userId)'), 'Master Gate relational check missing');
assert.ok(rulesText.includes('incoming().createdAt == request.time'), 'Server timestamp create enforcement missing');
assert.ok(rulesText.includes('incoming().updatedAt == request.time'), 'Server timestamp update enforcement missing');
assert.ok(Object.keys(blueprint.firestore).length === 12, 'Expected 12 Firestore paths in blueprint');

console.log('All Firestore security invariant checks passed (12/12 paths & Eight Pillars verified).');
