import os
from PIL import Image, ImageOps, ImageDraw

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO_PATH = os.path.join(BASE_DIR, "frontend", "src", "assets", "logo.png")
RES_DIR = os.path.join(BASE_DIR, "frontend", "android", "app", "src", "main", "res")
PUBLIC_DIR = os.path.join(BASE_DIR, "frontend", "public")

ICON_SIZES = {
    "mipmap-mdpi": (48, 48),
    "mipmap-hdpi": (72, 72),
    "mipmap-xhdpi": (96, 96),
    "mipmap-xxhdpi": (144, 144),
    "mipmap-xxxhdpi": (192, 192),
}

FOREGROUND_SIZES = {
    "mipmap-mdpi": (108, 108),
    "mipmap-hdpi": (162, 162),
    "mipmap-xhdpi": (216, 216),
    "mipmap-xxhdpi": (324, 324),
    "mipmap-xxxhdpi": (432, 432),
}

SPLASH_SIZES = {
    "drawable-port-mdpi": (320, 480),
    "drawable-port-hdpi": (480, 800),
    "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600),
    "drawable-port-xxxhdpi": (1280, 1920),
    "drawable-land-mdpi": (480, 320),
    "drawable-land-hdpi": (800, 480),
    "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960),
    "drawable-land-xxxhdpi": (1920, 1280),
}


def make_round_icon(img):
    mask = Image.new("L", img.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0) + img.size, fill=255)
    output = img.copy()
    output.putalpha(mask)
    return output


def generate_icons():
    print(f"Loading logo from: {LOGO_PATH}")
    logo = Image.open(LOGO_PATH).convert("RGBA")

    # 1. Generate Mipmap Icons
    for folder, size in ICON_SIZES.items():
        folder_path = os.path.join(RES_DIR, folder)
        os.makedirs(folder_path, exist_ok=True)

        canvas = Image.new("RGBA", size, (0, 0, 0, 0))
        logo_resized = logo.resize(size, Image.LANCZOS)
        canvas.paste(logo_resized, (0, 0), logo_resized)
        
        # Save ic_launcher.png
        canvas.save(os.path.join(folder_path, "ic_launcher.png"), "PNG")
        
        # Save ic_launcher_round.png
        round_icon = make_round_icon(canvas)
        round_icon.save(os.path.join(folder_path, "ic_launcher_round.png"), "PNG")
        print(f"Generated {folder}/ic_launcher.png ({size[0]}x{size[1]})")

    # 2. Generate Adaptive Foreground Icons
    for folder, size in FOREGROUND_SIZES.items():
        folder_path = os.path.join(RES_DIR, folder)
        os.makedirs(folder_path, exist_ok=True)

        canvas = Image.new("RGBA", size, (0, 0, 0, 0))
        # Adaptive safe zone: ~72x72 in 108x108 (approx 66-70%)
        inner_dim = int(size[0] * 0.72)
        logo_resized = logo.resize((inner_dim, inner_dim), Image.LANCZOS)
        offset = ((size[0] - inner_dim) // 2, (size[1] - inner_dim) // 2)
        canvas.paste(logo_resized, offset, logo_resized)

        canvas.save(os.path.join(folder_path, "ic_launcher_foreground.png"), "PNG")
        print(f"Generated {folder}/ic_launcher_foreground.png ({size[0]}x{size[1]})")

    # 3. Generate Splash screens with smooth #E8ECEF background
    bg_color = (232, 236, 239, 255)  # Soft Neumorphic background
    for folder, size in SPLASH_SIZES.items():
        folder_path = os.path.join(RES_DIR, folder)
        os.makedirs(folder_path, exist_ok=True)

        canvas = Image.new("RGBA", size, bg_color)
        target_logo_width = min(int(min(size) * 0.50), 450)
        logo_resized = logo.resize((target_logo_width, target_logo_width), Image.LANCZOS)
        offset = ((size[0] - target_logo_width) // 2, (size[1] - target_logo_width) // 2)
        canvas.paste(logo_resized, offset, logo_resized)

        canvas.save(os.path.join(folder_path, "splash.png"), "PNG")
        print(f"Generated {folder}/splash.png ({size[0]}x{size[1]})")

    # 4. Generate Web / Public Icons
    os.makedirs(PUBLIC_DIR, exist_ok=True)
    logo.resize((192, 192), Image.LANCZOS).save(os.path.join(PUBLIC_DIR, "android-chrome-192x192.png"), "PNG")
    logo.resize((512, 512), Image.LANCZOS).save(os.path.join(PUBLIC_DIR, "android-chrome-512x512.png"), "PNG")
    logo.resize((180, 180), Image.LANCZOS).save(os.path.join(PUBLIC_DIR, "apple-touch-icon.png"), "PNG")
    logo.resize((32, 32), Image.LANCZOS).save(os.path.join(PUBLIC_DIR, "favicon-32x32.png"), "PNG")
    logo.resize((16, 16), Image.LANCZOS).save(os.path.join(PUBLIC_DIR, "favicon-16x16.png"), "PNG")
    print("Generated all web & public brand icons.")


if __name__ == "__main__":
    generate_icons()
