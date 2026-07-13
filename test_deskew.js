const assert = require('assert');
const { determineSkew, rotate } = require('./deskew');

// 1. Test rotate function
console.log('Testing rotate function...');
const image = {
  width: 10,
  height: 10,
  data: new Uint8Array(10 * 10 * 4) // RGBA
};
// Fill image with red
for (let i = 0; i < image.data.length; i += 4) {
  image.data[i] = 255;   // R
  image.data[i+1] = 0;   // G
  image.data[i+2] = 0;   // B
  image.data[i+3] = 255; // A
}

// Rotate by 90 degrees
const rotated90 = rotate(image, 90, { resize: true });
assert.strictEqual(rotated90.width, 10);
assert.strictEqual(rotated90.height, 10);
assert.strictEqual(rotated90.data.length, 10 * 10 * 4);

// Rotate by 45 degrees
const rotated45 = rotate(image, 45, { resize: true });
assert.ok(rotated45.width > 10, 'Width should be larger due to resize');
assert.ok(rotated45.height > 10, 'Height should be larger due to resize');

console.log('Rotate function tests passed!');

// 2. Test determineSkew function with a blank image
console.log('Testing determineSkew function with a blank image...');
const blankImage = {
  width: 20,
  height: 20,
  data: new Uint8Array(20 * 20 * 4)
};
const blankAngle = determineSkew(blankImage);
assert.strictEqual(blankAngle, null, 'Blank image should return null angle');
console.log('Blank image test passed!');

// 3. Test determineSkew function with a synthetic horizontal line
console.log('Testing determineSkew function with a synthetic horizontal line...');
const lineImage = {
  width: 100,
  height: 100,
  data: new Uint8Array(100 * 100 * 4)
};
// Fill with white
lineImage.data.fill(255);
// Draw a black horizontal line across the middle (thickness 3 pixels)
for (let y = 49; y <= 51; y++) {
  for (let x = 10; x < 90; x++) {
    const idx = (y * 100 + x) * 4;
    lineImage.data[idx] = 0;
    lineImage.data[idx+1] = 0;
    lineImage.data[idx+2] = 0;
    lineImage.data[idx+3] = 255;
  }
}

const skewAngle = determineSkew(lineImage, { sigma: 1.0, numPeaks: 5 });
assert.ok(skewAngle !== null, 'Should detect a skew angle');
assert.ok(Math.abs(skewAngle) < 2.0, `Expected angle close to 0, got ${skewAngle}`);
console.log('Horizontal line test passed!');

console.log('All tests completed successfully.');
