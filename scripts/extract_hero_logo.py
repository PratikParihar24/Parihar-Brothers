import os
from PIL import Image, ImageDraw, ImageOps
import numpy as np

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERO_PATH = os.path.join(BASE_DIR, "frontend", "src", "assets", "hero.png")
LOGO_PATH = os.path.join(BASE_DIR, "frontend", "src", "assets", "logo.png")
RES_DIR = os.path.join(BASE_DIR, "frontend", "android", "app", "src", "main", "res")
PUBLIC_DIR = os.path.join(BASE_DIR, "frontend", "public")

def extract_clean_hero_badge():
    hero = Image.open(HERO_PATH).convert("RGBA")
    
    # Center of the circular badge in hero.png is (1253, 853)
    cx, cy = 1253, 853
    # Radius of the neumorphic circular disk
    # Let's check disk radius: the emblem is ~1150px wide, disk radius is ~680px (diameter 1360px)
    # Let's crop a square region around (cx, cy)
    box_size = 1480
    left = cx - box_size // 2
    top = cy - box_size // 2
    right = left + box_size
    bottom = top + box_size
    
    cropped = hero.crop((left, top, right, bottom))
    
    # Create smooth anti-aliased circular alpha mask for the outer disk
    mask = Image.new("L", (box_size, box_size), 0)
    draw = ImageDraw.Draw(mask)
    # Circular disk with soft edge
    disk_radius = 690
    center = box_size // 2
    draw.ellipse(
        (center - disk_radius, center - disk_radius, center + disk_radius, center + disk_radius),
        fill=255
    )
    
    # Apply circular mask
    output = cropped.copy()
    output.putalpha(mask)
    
    # Save as primary logo.png
    output.save(LOGO_PATH, "PNG")
    print(f"Successfully generated pristine circular logo from hero.png -> {LOGO_PATH}")
    return output

if __name__ == "__main__":
    extract_clean_hero_badge()
