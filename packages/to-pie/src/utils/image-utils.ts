/**
 * Image dimensions for conversion, and image path resolution relative to an item.
 */

import { existsSync, readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { measureImage, UnmeasurableImageError } from './image-dimensions.js';

export interface ImageDimensions {
  width: number;
  height: number;
  type?: string;
}

/**
 * Either the dimensions, or why they are unavailable. The reason reaches the conversion
 * error, so an author whose AVIF hotspot stops converting is told to supply width/height
 * instead of seeing an unexplained failure.
 */
export type ImageDimensionsResult =
  | { dimensions: ImageDimensions; reason?: undefined }
  | { dimensions: null; reason: string };

function measure(bytes: Uint8Array, label: string): ImageDimensionsResult {
  try {
    const { width, height, type } = measureImage(bytes);
    return { dimensions: { width, height, type } };
  } catch (error) {
    if (error instanceof UnmeasurableImageError) {
      return {
        dimensions: null,
        reason:
          `${label} is not an image this converter measures (${error.message}). Supply width and ` +
          'height on the image element, or convert the image to PNG, JPEG, GIF, WebP or SVG.',
      };
    }
    const detail = error instanceof Error ? error.message : String(error);
    return { dimensions: null, reason: `${label} could not be read as an image: ${detail}` };
  }
}

/** Image dimensions from a file path. */
export function getImageDimensions(imagePath: string): ImageDimensionsResult {
  if (!existsSync(imagePath)) {
    return { dimensions: null, reason: `${imagePath} does not exist` };
  }

  return measure(new Uint8Array(readFileSync(imagePath)), imagePath);
}

/** Image dimensions from bytes already in memory. */
export function getImageDimensionsFromBuffer(
  buffer: Buffer,
  label = 'image'
): ImageDimensionsResult {
  return measure(new Uint8Array(buffer), label);
}

/**
 * Resolve image path relative to QTI item file
 *
 * @param imageUrl - Image URL/path from QTI XML (e.g., "images/photo.jpg")
 * @param itemFilePath - Path to the QTI item XML file
 * @returns Resolved absolute path to image file
 */
export function resolveImagePath(imageUrl: string, itemFilePath: string): string {
  // Get directory containing the item file
  const itemDir = dirname(itemFilePath);

  // Extract just the filename from URL (handles both relative paths and filenames)
  const filename = imageUrl.substring(imageUrl.lastIndexOf('/') + 1);

  // Look for image in same directory as item
  let imagePath = resolve(itemDir, filename);
  if (existsSync(imagePath)) {
    return imagePath;
  }

  // Try with full relative path
  imagePath = resolve(itemDir, imageUrl);
  if (existsSync(imagePath)) {
    return imagePath;
  }

  // Try looking in images/ subdirectory
  imagePath = resolve(itemDir, 'images', filename);
  if (existsSync(imagePath)) {
    return imagePath;
  }

  // Return best guess even if not found (caller will handle)
  return resolve(itemDir, imageUrl);
}
