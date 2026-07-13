export interface Image {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray | Buffer;
}

export interface DetermineSkewOptions {
  /**
   * Blur strength (Gaussian sigma). Default: 3.0.
   */
  sigma?: number;
  /**
   * Number of peaks to detect in Hough space. Default: 20.
   */
  numPeaks?: number;
  /**
   * Range of angle returned (-90 to 90 degrees if true, else -45 to 45). Default: false.
   */
  anglePm90?: boolean;
  /**
   * Minimum angle in degrees to consider.
   */
  minAngle?: number;
  /**
   * Maximum angle in degrees to consider.
   */
  maxAngle?: number;
  /**
   * Minimum deviation between angles in degrees. Default: 1.0.
   */
  minDeviation?: number;
  /**
   * Backward-compatibility: number of angles to check.
   */
  numAngles?: number;
}

export interface RotateOptions {
  /**
   * Calculate output dimensions to fit the rotated content. Default: true.
   */
  resize?: boolean;
  /**
   * Background color to fill rotated corners. Can be a gray value (0-255) or RGB/RGBA array. Default: [0, 0, 0, 0].
   */
  background?: number | number[];
}

/**
 * Calculate the skew angle of an image containing text.
 * @returns The skew angle in degrees, or null if no skew is found.
 */
export function determineSkew(image: Image, options?: DetermineSkewOptions): number | null;

/**
 * Rotate an RGBA image around its center by a given angle.
 */
export function rotate(image: Image, angleDegrees: number, options?: RotateOptions): Image;
