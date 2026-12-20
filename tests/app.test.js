const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.join(__dirname, '..');

test('Main application file exists', () => {
  assert.equal(
    fs.existsSync(path.join(projectRoot, 'index.js')),
    true
  );
});

test('Main HTML file exists', () => {
  assert.equal(
    fs.existsSync(path.join(projectRoot, 'public', 'index.html')),
    true
  );
});

test('Main JavaScript file exists', () => {
  assert.equal(
    fs.existsSync(path.join(projectRoot, 'public', 'app.js')),
    true
  );
});

test('Docker Compose configuration exists', () => {
  assert.equal(
    fs.existsSync(path.join(projectRoot, 'docker-compose.yml')),
    true
  );
});