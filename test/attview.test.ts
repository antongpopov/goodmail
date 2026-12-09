import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserStub } from './helpers.ts';
import { inlineContentType } from '../server/mime.ts';

browserStub();
const { previewKind } = await import('../web/src/util.ts');

test('inlineContentType: safe types by MIME type or extension, everything else octet-stream', () => {
  assert.equal(inlineContentType('a.pdf', 'application/pdf'), 'application/pdf');
  assert.equal(inlineContentType('scan.PDF', 'application/octet-stream'), 'application/pdf');
  assert.equal(inlineContentType('x', 'image/jpg'), 'image/jpeg');
  assert.equal(inlineContentType('IMG_1.jpeg', ''), 'image/jpeg');
  assert.equal(inlineContentType('n.txt', 'text/plain; charset=iso-8859-1'), 'text/plain; charset=utf-8');
  assert.equal(inlineContentType('page.html', 'text/html'), 'application/octet-stream');
  assert.equal(inlineContentType('logo.svg', 'image/svg+xml'), 'application/octet-stream');
  assert.equal(inlineContentType('evil.pdf', 'text/html'), 'application/pdf');
  assert.equal(inlineContentType('doc.docx', undefined), 'application/octet-stream');
});

test('previewKind matches what the server serves inline', () => {
  assert.equal(previewKind('a.pdf', 'application/octet-stream'), 'pdf');
  assert.equal(previewKind('photo', 'image/jpeg'), 'image');
  assert.equal(previewKind('IMG.HEIC', ''), 'image');
  assert.equal(previewKind('n.txt', ''), 'text');
  assert.equal(previewKind('logo.svg', 'image/svg+xml'), null);
  assert.equal(previewKind('doc.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'), null);
});
