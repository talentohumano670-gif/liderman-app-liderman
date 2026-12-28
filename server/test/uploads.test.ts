import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageProblem, findInvalidUpload } from '../src/uploads.ts';

// 1×1 pixel images
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const SVG_XSS = 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="alert(1)"/>').toString('base64');
const EXE_AS_JPEG = 'data:image/jpeg;base64,' + Buffer.from('MZ\x90\x00 this is an executable').toString('base64');
const HTML = 'data:text/html;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');

test('real images are accepted', () => {
  assert.equal(imageProblem(PNG), null);
  assert.equal(imageProblem(JPEG), null);
});

test('SVG, HTML and files disguised as images are rejected', () => {
  assert.match(String(imageProblem(SVG_XSS)), /formato no permitido/);
  assert.match(String(imageProblem(HTML)), /formato no permitido/);
  assert.match(String(imageProblem(EXE_AS_JPEG)), /no corresponde a una imagen/);
});

test('oversized images are rejected', () => {
  const big = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(1_600_000)]).toString('base64');
  assert.match(String(imageProblem(big)), /demasiado grande/);
});

test('collections: data URLs only allowed as valid images in image fields', () => {
  assert.equal(findInvalidUpload([{ nombre: 'Cliente', logo: PNG, unidades: [] }]), null);
  assert.equal(findInvalidUpload([{ fotos: [JPEG, PNG] }]), null);
  assert.match(String(findInvalidUpload([{ nombre: 'X', logo: SVG_XSS }])), /^\[0\]\.logo: formato no permitido/);
  assert.match(String(findInvalidUpload([{ observaciones: HTML }])), /archivo no permitido en este campo/);
  assert.match(String(findInvalidUpload({ fotos: [PNG, EXE_AS_JPEG] })), /fotos\[1\].*no corresponde/);
  assert.equal(findInvalidUpload([{ nombre: 'data: no es archivo pero empieza distinto' }]), null);
});
