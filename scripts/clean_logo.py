import os
import numpy as np
from PIL import Image, ImageFilter, ImageOps

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO_PATH = os.path.join(BASE_DIR, "frontend", "src", "assets", "logo.png")
BACKUP_PATH = os.path.join(BASE_DIR, "frontend", "src", "assets", "logo_orig_backup.png")

def clean_logo():
    if not os.path.exists(BACKUP_PATH):
        import shutil
        shutil.copy2(LOGO_PATH, BACKUP_PATH)
        print("Backed up original logo.")

    img = Image.open(BACKUP_PATH).convert("RGBA")
    arr = np.array(img, dtype=float)
    
    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]
    a = arr[:, :, 3]

    # Calculate saturation & brightness
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    delta = max_c - min_c
    brightness = (r + g + b) / 3.0
    
    # Saturation (0 to 1)
    saturation = np.zeros_like(brightness)
    non_zero = max_c > 0
    saturation[non_zero] = delta[non_zero] / max_c[non_zero]

    # Color difference between channels
    color_diff = np.maximum(np.abs(r - g), np.maximum(np.abs(g - b), np.abs(r - b)))

    # The checkerboard consists of light gray (~190-215) and white (~240-255) squares with almost zero saturation.
    # The logo itself is vivid blue (high saturation, high blue channel) or dark navy/shadows (low brightness < 70).
    # White borders of the logo have high brightness but are contiguous with the logo structure.
    # Let's detect checkerboard:
    # 1. Grayscale pattern: low color difference (< 18) AND brightness between 160 and 255 AND saturation < 0.12
    is_checkerboard = (color_diff < 18) & (brightness > 160) & (saturation < 0.12)

    # Let's also check for nearly-white edge noise outside the logo:
    # Any near-white / near-gray with saturation < 0.15 and brightness > 150
    is_noise_gray = (color_diff < 25) & (brightness > 150) & (saturation < 0.15) & (b < 200)

    # Logo components:
    # - Strong blue: b > r + 15 and b > g + 10
    # - Deep navy outline/shadow: brightness < 80, with b >= r
    # - Cyan/light blue arrow/highlight: b > 140 and saturation > 0.2
    
    new_a = np.copy(a)
    new_a[is_checkerboard] = 0
    new_a[is_noise_gray] = 0

    # Also clean transparent borders
    cleaned_arr = np.copy(arr)
    cleaned_arr[:, :, 3] = new_a
    cleaned_img = Image.fromarray(cleaned_arr.astype(np.uint8), mode="RGBA")

    # Clean up isolated noise pixels using Alpha mask cleanup
    alpha = cleaned_img.split()[3]
    
    # Smooth edges with slight feather for flawless antialiasing
    # Get bounding box of the logo
    bbox = alpha.getbbox()
    if bbox:
        # Crop tight with 40px margin
        margin = 40
        w, h = cleaned_img.size
        crop_box = (
            max(0, bbox[0] - margin),
            max(0, bbox[1] - margin),
            min(w, bbox[2] + margin),
            min(h, bbox[3] + margin)
        )
        cleaned_img = cleaned_img.crop(crop_box)

    # Make canvas square
    max_dim = max(cleaned_img.width, cleaned_img.height)
    square_canvas = Image.new("RGBA", (max_dim, max_dim), (0, 0, 0, 0))
    offset = ((max_dim - cleaned_img.width) // 2, (max_dim - cleaned_img.height) // 2)
    square_canvas.paste(cleaned_img, offset, cleaned_img)

    # Save cleaned logo
    square_canvas.save(LOGO_PATH, "PNG")
    print(f"Saved pristine cleaned logo to {LOGO_PATH} (size: {square_canvas.size})")

if __name__ == "__main__":
    clean_logo()
