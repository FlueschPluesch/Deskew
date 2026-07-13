#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const { PNG } = require('pngjs');
const { determineSkew, rotate } = require('./deskew');

function showHelp() {
  console.log(`
Usage: deskew [options] <input>

Read a tilted image file and calculate the skew angle.
Optionally saves a corrected (rotated) version of the image.

Positionals:
  input                   Input PNG file name.

Options:
  -o, --output <path>     Output file path.
  --sigma <val>           Blur strength (Gaussian sigma). Default: 3.0.
  --num-peaks <val>       Number of peaks to detect. Default: 20.
  --num-angles <val>      The number of angles to check (search precision). Default: 180.
  --background <val>      Background color for rotated corners.
                          Use single value (0-255) for gray or comma-separated RGB values (e.g. 255,255,255).
  -h, --help              Show this help message.
`);
}

function loadPng(filePath) {
  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(new PNG())
      .on('parsed', function () {
        resolve(this);
      })
      .on('error', reject);
  });
}

function savePng(filePath, png) {
  return new Promise((resolve, reject) => {
    const stream = fs.createWriteStream(filePath);
    png.pack()
      .pipe(stream)
      .on('finish', resolve)
      .on('error', reject);
  });
}

async function main() {
  const optionsConfig = {
    output: { type: 'string', short: 'o' },
    sigma: { type: 'string', default: '3.0' },
    'num-peaks': { type: 'string', default: '20' },
    'num-angles': { type: 'string', default: '180' },
    background: { type: 'string' },
    help: { type: 'boolean', short: 'h' }
  };

  let args;
  try {
    args = parseArgs({ options: optionsConfig, allowPositionals: true });
  } catch (err) {
    console.error(`Error: ${err.message}`);
    showHelp();
    process.exit(1);
  }

  const { values, positionals } = args;

  if (values.help) {
    showHelp();
    process.exit(0);
  }

  if (positionals.length < 1) {
    console.error('Error: Input file path is required.');
    showHelp();
    process.exit(1);
  }

  const inputPath = positionals[0];
  const outputPath = values.output;
  const sigma = parseFloat(values.sigma);
  const numPeaks = parseInt(values['num-peaks'], 10);
  const numAngles = parseInt(values['num-angles'], 10);

  if (isNaN(sigma)) {
    console.error('Error: sigma must be a number.');
    process.exit(1);
  }
  if (isNaN(numPeaks)) {
    console.error('Error: num-peaks must be an integer.');
    process.exit(1);
  }
  if (isNaN(numAngles)) {
    console.error('Error: num-angles must be an integer.');
    process.exit(1);
  }

  let bg = null;
  if (values.background) {
    const parts = values.background.split(',').map(x => parseInt(x.trim(), 10));
    if (parts.some(isNaN)) {
      console.error('Error: background must be a number or comma-separated integers.');
      process.exit(1);
    }
    if (parts.length === 1) {
      bg = [parts[0], parts[0], parts[0], 255];
    } else if (parts.length === 3) {
      bg = [parts[0], parts[1], parts[2], 255];
    } else if (parts.length === 4) {
      bg = parts;
    } else {
      console.error('Error: background must be gray (1 value), RGB (3 values), or RGBA (4 values).');
      process.exit(1);
    }
  }

  try {
    const png = await loadPng(inputPath);

    const angle = determineSkew(
      { width: png.width, height: png.height, data: png.data },
      { sigma, numPeaks, numAngles }
    );

    if (!outputPath) {
      console.log(`Estimated angle: ${angle !== null ? angle.toFixed(4) : 'None'}`);
    } else {
      if (angle === null) {
        console.error('Error: Could not determine skew angle.');
        process.exit(1);
      }

      console.log(`Estimated angle: ${angle.toFixed(4)}`);
      console.log(`Rotating and saving to ${outputPath}...`);

      const rotatedImg = rotate(
        { width: png.width, height: png.height, data: png.data },
        angle,
        { resize: true, background: bg }
      );

      const outPng = new PNG({ width: rotatedImg.width, height: rotatedImg.height });
      outPng.data = Buffer.from(rotatedImg.data);

      await savePng(outputPath, outPng);
      console.log('Done.');
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
