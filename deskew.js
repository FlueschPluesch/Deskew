const fs = require('fs');

/**
 * Perform Gaussian Blur on a 1D Float32Array image.
 * Uses a separable 2D Gaussian kernel for O(N * K) performance.
 */
function gaussianBlur(img, W, H, sigma) {
  const radius = Math.ceil(3 * sigma);
  const size = 2 * radius + 1;
  const kernel = new Float32Array(size);
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const x = i - radius;
    kernel[i] = Math.exp(-(x * x) / (2 * sigma * sigma));
    sum += kernel[i];
  }
  for (let i = 0; i < size; i++) {
    kernel[i] /= sum;
  }

  // Horizontal blur pass
  const temp = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const rowOffset = y * W;
    for (let x = 0; x < W; x++) {
      let val = 0;
      for (let k = -radius; k <= radius; k++) {
        let kx = x + k;
        if (kx < 0) kx = 0;
        else if (kx >= W) kx = W - 1;
        val += img[rowOffset + kx] * kernel[k + radius];
      }
      temp[rowOffset + x] = val;
    }
  }

  // Vertical blur pass
  const smoothed = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let val = 0;
      for (let k = -radius; k <= radius; k++) {
        let ky = y + k;
        if (ky < 0) ky = 0;
        else if (ky >= H) ky = H - 1;
        val += temp[ky * W + x] * kernel[k + radius];
      }
      smoothed[y * W + x] = val;
    }
  }

  return smoothed;
}

/**
 * Canny edge detector.
 * Returns a binary Uint8Array edge map.
 */
function canny(gray, W, H, sigma = 3.0, lowThreshold = 0.1, highThreshold = 0.2) {
  // 1. Smooth image
  const smoothed = gaussianBlur(gray, W, H, sigma);

  // 2. Sobel gradients
  const jsobel = new Float32Array(W * H); // x derivative
  const isobel = new Float32Array(W * H); // y derivative
  const magnitude = new Float32Array(W * H);

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      // Sobel kernel for x (horizontal derivative)
      const gx =
        -smoothed[(y - 1) * W + (x - 1)] + smoothed[(y - 1) * W + (x + 1)]
        - 2 * smoothed[y * W + (x - 1)] + 2 * smoothed[y * W + (x + 1)]
        - smoothed[(y + 1) * W + (x - 1)] + smoothed[(y + 1) * W + (x + 1)];

      // Sobel kernel for y (vertical derivative)
      const gy =
        -smoothed[(y - 1) * W + (x - 1)] - 2 * smoothed[(y - 1) * W + x] - smoothed[(y - 1) * W + (x + 1)]
        + smoothed[(y + 1) * W + (x - 1)] + 2 * smoothed[(y + 1) * W + x] + smoothed[(y + 1) * W + (x + 1)];

      jsobel[idx] = gx;
      isobel[idx] = gy;
      magnitude[idx] = Math.sqrt(gx * gx + gy * gy);
    }
  }

  // 3. Non-maximum suppression (bilinear interpolation)
  const nms = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      const mag = magnitude[idx];
      if (mag < lowThreshold) continue;

      const gx = jsobel[idx];
      const gy = isobel[idx];
      const abs_gx = Math.abs(gx);
      const abs_gy = Math.abs(gy);

      let g1 = 0;
      let g2 = 0;

      if (abs_gx >= abs_gy) {
        // horizontal direction
        const s_x = gx > 0 ? 1 : -1;
        const s_y = gy > 0 ? 1 : (gy < 0 ? -1 : 0);
        const weight = abs_gy / (abs_gx || 1);

        const mag_x_sy = magnitude[y * W + x + s_x];
        const mag_x_sy_dy = magnitude[(y + s_y) * W + x + s_x];
        g1 = (1 - weight) * mag_x_sy + weight * mag_x_sy_dy;

        const mag_nx_sy = magnitude[y * W + x - s_x];
        const mag_nx_sy_dy = magnitude[(y - s_y) * W + x - s_x];
        g2 = (1 - weight) * mag_nx_sy + weight * mag_nx_sy_dy;
      } else {
        // vertical direction
        const s_x = gx > 0 ? 1 : (gx < 0 ? -1 : 0);
        const s_y = gy > 0 ? 1 : -1;
        const weight = abs_gx / (abs_gy || 1);

        const mag_y_sx = magnitude[(y + s_y) * W + x];
        const mag_y_sx_dx = magnitude[(y + s_y) * W + x + s_x];
        g1 = (1 - weight) * mag_y_sx + weight * mag_y_sx_dx;

        const mag_ny_sx = magnitude[(y - s_y) * W + x];
        const mag_ny_sx_dx = magnitude[(y - s_y) * W + x - s_x];
        g2 = (1 - weight) * mag_ny_sx + weight * mag_ny_sx_dx;
      }

      if (mag >= g1 && mag >= g2) {
        nms[idx] = mag;
      } else {
        nms[idx] = 0;
      }
    }
  }

  // 4. Hysteresis Thresholding
  const edges = new Uint8Array(W * H);
  const stack = [];

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      if (nms[idx] >= highThreshold && edges[idx] === 0) {
        edges[idx] = 1;
        stack.push(idx);

        while (stack.length > 0) {
          const curr = stack.pop();
          const cx = curr % W;
          const cy = Math.floor(curr / W);

          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx >= 0 && nx < W && ny >= 0 && ny < H) {
                const nIdx = ny * W + nx;
                if (edges[nIdx] === 0 && nms[nIdx] >= lowThreshold) {
                  edges[nIdx] = 1;
                  stack.push(nIdx);
                }
              }
            }
          }
        }
      }
    }
  }

  return edges;
}

/**
 * Perform a straight line Hough Transform on a binary edge map.
 */
function houghLine(edges, width, height, angles, dists, diagonal) {
  const numAngles = angles.length;
  const numDists = dists.length;

  const hspace = Array.from({ length: numDists }, () => new Int32Array(numAngles));

  const cosTable = new Float64Array(numAngles);
  const sinTable = new Float64Array(numAngles);
  for (let thetaIdx = 0; thetaIdx < numAngles; thetaIdx++) {
    cosTable[thetaIdx] = Math.cos(angles[thetaIdx]);
    sinTable[thetaIdx] = Math.sin(angles[thetaIdx]);
  }

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      if (edges[rowOffset + x]) {
        for (let thetaIdx = 0; thetaIdx < numAngles; thetaIdx++) {
          const rho = x * cosTable[thetaIdx] + y * sinTable[thetaIdx];
          const rhoIdx = Math.round(rho) + diagonal;
          if (rhoIdx >= 0 && rhoIdx < numDists) {
            hspace[rhoIdx][thetaIdx]++;
          }
        }
      }
    }
  }

  return hspace;
}

/**
 * Return peaks in Hough space with non-maximum suppression.
 */
function houghLinePeaks(hspace, angles, dists, numPeaks = 20, threshold = null, minDistance = 9, minAngle = 10) {
  const rows = hspace.length; // distances (M)
  const cols = hspace[0].length; // angles (N)

  let maxVal = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (hspace[r][c] > maxVal) {
        maxVal = hspace[r][c];
      }
    }
  }

  if (threshold === null) {
    threshold = 0.5 * maxVal;
  }

  const imgMax = hspace.map(row => Int32Array.from(row));

  const peaksH = [];
  const peaksA = [];
  const peaksD = [];

  for (let p = 0; p < numPeaks; p++) {
    let maxValCurrent = -1;
    let maxR = -1;
    let maxC = -1;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (imgMax[r][c] > maxValCurrent) {
          maxValCurrent = imgMax[r][c];
          maxR = r;
          maxC = c;
        }
      }
    }

    if (maxValCurrent <= threshold) {
      break;
    }

    peaksH.push(maxValCurrent);
    peaksA.push(angles[maxC]);
    peaksD.push(dists[maxR]);

    // Suppress neighborhood
    for (let dr = -minDistance; dr <= minDistance; dr++) {
      for (let dc = -minAngle; dc <= minAngle; dc++) {
        let r_nh = maxR + dr;
        let c_nh = maxC + dc;

        if (r_nh < 0 || r_nh >= rows) {
          continue;
        }

        // Wrap col index (angles are continuous)
        if (c_nh < 0) {
          c_nh += cols;
          r_nh = rows - r_nh;
        } else if (c_nh >= cols) {
          c_nh -= cols;
          r_nh = rows - r_nh;
        }

        if (r_nh >= 0 && r_nh < rows) {
          imgMax[r_nh][c_nh] = 0;
        }
      }
    }
  }

  return {
    hspace: peaksH,
    angles: peaksA,
    dists: peaksD
  };
}

function maxValue2D(matrix) {
  let maxVal = 0;
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] > maxVal) {
        maxVal = row[c];
      }
    }
  }
  return maxVal;
}

/**
 * Determine the skew angle of an image in degrees.
 * @param {object} image An object with {width, height, data} representing an RGBA/RGB image.
 * @param {object} [options] Options for skew detection.
 */
function determineSkew(image, options = {}) {
  const sigma = options.sigma !== undefined ? options.sigma : 3.0;
  const numPeaks = options.numPeaks !== undefined ? options.numPeaks : 20;
  const anglePm90 = !!options.anglePm90;
  const minAngle = options.minAngle !== undefined && options.minAngle !== null ? options.minAngle * Math.PI / 180 : null;
  const maxAngle = options.maxAngle !== undefined && options.maxAngle !== null ? options.maxAngle * Math.PI / 180 : null;
  const minDeviation = (options.minDeviation !== undefined ? options.minDeviation : 1.0) * Math.PI / 180;

  const { width, height } = image;
  const gray = new Float32Array(width * height);
  const data = image.data;

  // Convert to grayscale normalized [0.0, 1.0]
  if (data.length === width * height * 4) {
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const a = data[idx + 3] / 255;
      // Blend with white background
      const rBlend = a * r + (1 - a);
      const gBlend = a * g + (1 - a);
      const bBlend = a * b + (1 - a);
      gray[i] = 0.2125 * rBlend + 0.7154 * gBlend + 0.0721 * bBlend;
    }
  } else if (data.length === width * height * 3) {
    for (let i = 0; i < width * height; i++) {
      const idx = i * 3;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      gray[i] = 0.2125 * r + 0.7154 * g + 0.0721 * b;
    }
  } else if (data.length === width * height) {
    for (let i = 0; i < width * height; i++) {
      gray[i] = data[i] <= 1 ? data[i] : data[i] / 255;
    }
  } else {
    throw new Error('Unsupported image data format. Expected RGBA, RGB, or Grayscale.');
  }

  // 1. Canny
  const edges = canny(gray, width, height, sigma);

  // 2. Hough parameters
  const numAngles = Math.round(Math.PI / minDeviation);
  const angles = new Float64Array(numAngles);
  for (let i = 0; i < numAngles; i++) {
    angles[i] = -Math.PI / 2 + i * Math.PI / numAngles;
  }

  const diagonal = Math.ceil(Math.sqrt(width * width + height * height));
  const numDists = 2 * diagonal + 1;
  const dists = new Float64Array(numDists);
  for (let i = 0; i < numDists; i++) {
    dists[i] = -diagonal + i;
  }

  // 3. Hough Line Transform
  const hspace = houghLine(edges, width, height, angles, dists, diagonal);

  // 4. Hough Peaks
  const { angles: peaksA } = houghLinePeaks(
    hspace,
    angles,
    dists,
    numPeaks,
    0.05 * maxValue2D(hspace)
  );

  if (peaksA.length === 0) {
    return null;
  }

  // 5. Correct peaks
  const correctedAngles = peaksA.map(a => {
    if (anglePm90) {
      return ((a % Math.PI) + Math.PI) % Math.PI - Math.PI / 2;
    } else {
      const val = a + Math.PI / 4;
      const mod = Math.PI / 2;
      return ((val % mod) + mod) % mod - Math.PI / 4;
    }
  });

  // Filter angles
  const filteredAngles = [];
  for (let i = 0; i < correctedAngles.length; i++) {
    const a = correctedAngles[i];
    if (minAngle !== null && a < minAngle) continue;
    if (maxAngle !== null && a > maxAngle) continue;
    filteredAngles.push(a);
  }

  if (filteredAngles.length === 0) {
    return null;
  }

  // Frequency grouping
  const freqs = new Map();
  for (const a of filteredAngles) {
    const key = Math.round(a * 1e12) / 1e12;
    freqs.set(key, (freqs.get(key) || 0) + 1);
  }

  let maxFreq = -1;
  let bestAngle = null;
  for (const [angle, freq] of freqs.entries()) {
    if (freq > maxFreq) {
      maxFreq = freq;
      bestAngle = angle;
    }
  }

  if (bestAngle === null) {
    return null;
  }

  return bestAngle * 180 / Math.PI;
}

/**
 * Rotate an RGBA image around its center by a given angle in degrees.
 * If resize is true, the output image dimensions are calculated to fit the rotated contents.
 */
function rotate(image, angleDegrees, options = {}) {
  const { width, height, data } = image;
  const angleRad = -angleDegrees * Math.PI / 180; // Match scikit-image's rotation direction
  const resize = options.resize !== undefined ? options.resize : true;

  let bg = [0, 0, 0, 0];
  if (options.background !== undefined && options.background !== null) {
    if (Array.isArray(options.background)) {
      bg = options.background;
    } else if (typeof options.background === 'number') {
      bg = [options.background, options.background, options.background, 255];
    }
  }

  const cos = Math.abs(Math.cos(angleRad));
  const sin = Math.abs(Math.sin(angleRad));

  const newWidth = resize ? Math.round(width * cos + height * sin) : width;
  const newHeight = resize ? Math.round(width * sin + height * cos) : height;

  const cx0 = (width - 1) / 2;
  const cy0 = (height - 1) / 2;
  const cx1 = (newWidth - 1) / 2;
  const cy1 = (newHeight - 1) / 2;

  const newData = new Uint8Array(newWidth * newHeight * 4);

  for (let y1 = 0; y1 < newHeight; y1++) {
    for (let x1 = 0; x1 < newWidth; x1++) {
      const dx = x1 - cx1;
      const dy = y1 - cy1;

      const x0 = dx * Math.cos(-angleRad) - dy * Math.sin(-angleRad) + cx0;
      const y0 = dx * Math.sin(-angleRad) + dy * Math.cos(-angleRad) + cy0;

      const destIdx = (y1 * newWidth + x1) * 4;

      const xFloor = Math.floor(x0);
      const yFloor = Math.floor(y0);
      const xCeil = xFloor + 1;
      const yCeil = yFloor + 1;

      if (xFloor >= 0 && xCeil < width && yFloor >= 0 && yCeil < height) {
        const tx = x0 - xFloor;
        const ty = y0 - yFloor;

        const idx00 = (yFloor * width + xFloor) * 4;
        const idx10 = (yFloor * width + xCeil) * 4;
        const idx01 = (yCeil * width + xFloor) * 4;
        const idx11 = (yCeil * width + xCeil) * 4;

        for (let c = 0; c < 4; c++) {
          const p00 = data[idx00 + c];
          const p10 = data[idx10 + c];
          const p01 = data[idx01 + c];
          const p11 = data[idx11 + c];

          const val = (1 - tx) * (1 - ty) * p00 +
                      tx * (1 - ty) * p10 +
                      (1 - tx) * ty * p01 +
                      tx * ty * p11;

          newData[destIdx + c] = Math.round(val);
        }
      } else {
        newData[destIdx] = bg[0];
        newData[destIdx + 1] = bg[1];
        newData[destIdx + 2] = bg[2];
        newData[destIdx + 3] = bg[3] !== undefined ? bg[3] : 255;
      }
    }
  }

  return {
    width: newWidth,
    height: newHeight,
    data: newData
  };
}

module.exports = {
  determineSkew,
  canny,
  houghLine,
  houghLinePeaks,
  rotate
};
