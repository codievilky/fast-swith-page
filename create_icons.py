from pathlib import Path

from PIL import Image, ImageDraw


ICON_DIR = Path(__file__).parent / "icons"
BASE_SIZE = 128
OUTPUT_SIZES = (16, 32, 48, 128)


def hex_to_rgb(hex_color):
    hex_color = hex_color.lstrip("#")
    return tuple(int(hex_color[index:index + 2], 16) for index in (0, 2, 4))


def lerp(start, end, progress):
    return int(start + (end - start) * progress)


def blend(color_a, color_b, progress):
    return tuple(lerp(a, b, progress) for a, b in zip(color_a, color_b))


def scaled_rect(rect, scale):
    return tuple(value * scale for value in rect)


def scaled_points(points, scale):
    return [(x * scale, y * scale) for x, y in points]


def draw_round_rect(draw, rect, radius, fill, scale):
    draw.rounded_rectangle(scaled_rect(rect, scale), radius=radius * scale, fill=fill)


def draw_gradient_background(image, scale):
    width, height = image.size
    colors = [
        hex_to_rgb("#0078d4"),
        hex_to_rgb("#0f8fbd"),
        hex_to_rgb("#16a34a"),
    ]

    gradient = Image.new("RGBA", image.size)
    pixels = gradient.load()

    for y in range(height):
        for x in range(width):
            progress = (x + y) / (width + height - 2)
            if progress < 0.55:
                color = blend(colors[0], colors[1], progress / 0.55)
            else:
                color = blend(colors[1], colors[2], (progress - 0.55) / 0.45)
            pixels[x, y] = (*color, 255)

    mask = Image.new("L", image.size, 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle(
        scaled_rect((8, 8, 120, 120), scale),
        radius=26 * scale,
        fill=255,
    )
    image.alpha_composite(Image.composite(gradient, Image.new("RGBA", image.size), mask))


def rounded_icon_mask(size, scale):
    mask = Image.new("L", (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle(
        scaled_rect((8, 8, 120, 120), scale),
        radius=26 * scale,
        fill=255,
    )
    return mask


def draw_icon(size):
    scale = max(4, round(size / BASE_SIZE * 8))
    canvas_size = BASE_SIZE * scale
    image = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw_gradient_background(image, scale)

    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    highlight = Image.new("RGBA", image.size, (0, 0, 0, 0))
    highlight_draw = ImageDraw.Draw(highlight)
    highlight_draw.pieslice(scaled_rect((0, -12, 144, 106), scale), 180, 360, fill=(255, 255, 255, 26))
    overlay.alpha_composite(Image.composite(highlight, Image.new("RGBA", image.size), rounded_icon_mask(canvas_size, scale)))

    draw_round_rect(draw, (38, 32, 106, 82), 10, (7, 55, 99, 54), scale)
    draw_round_rect(draw, (34, 28, 102, 78), 10, (191, 219, 254, 224), scale)
    draw_round_rect(draw, (42, 39, 84, 45), 3, (96, 165, 250, 184), scale)
    draw_round_rect(draw, (42, 52, 90, 58), 3, (219, 234, 254, 220), scale)

    draw_round_rect(draw, (28, 47, 108, 105), 11, (7, 55, 99, 58), scale)
    draw_round_rect(draw, (24, 43, 104, 101), 11, (255, 255, 255, 255), scale)

    for cx, fill in ((36, "#38bdf8"), (46, "#7dd3fc"), (56, "#bbf7d0")):
        radius = 3.4
        draw.ellipse(scaled_rect((cx - radius, 56 - radius, cx + radius, 56 + radius), scale), fill=(*hex_to_rgb(fill), 255))

    draw_round_rect(draw, (35, 68, 93, 73.5), 2.75, (*hex_to_rgb("#dbeafe"), 255), scale)
    draw_round_rect(draw, (35, 79, 80, 84.5), 2.75, (*hex_to_rgb("#dcfce7"), 255), scale)

    arrow_width = 8 * scale
    draw.line(scaled_points([(42, 66), (81, 66)], scale), fill=(*hex_to_rgb("#0284c7"), 255), width=arrow_width)
    draw.polygon(scaled_points([(80, 56), (98, 66), (80, 76)], scale), fill=(*hex_to_rgb("#0284c7"), 255))
    draw.line(scaled_points([(86, 84), (47, 84)], scale), fill=(*hex_to_rgb("#16a34a"), 255), width=arrow_width)
    draw.polygon(scaled_points([(48, 74), (30, 84), (48, 94)], scale), fill=(*hex_to_rgb("#16a34a"), 255))

    image.alpha_composite(overlay)
    return image.resize((size, size), Image.Resampling.LANCZOS)


def main():
    ICON_DIR.mkdir(exist_ok=True)

    for size in OUTPUT_SIZES:
        icon = draw_icon(size)
        icon.save(ICON_DIR / f"icon{size}.png")

    print("Generated icons: " + ", ".join(f"icon{size}.png" for size in OUTPUT_SIZES))


if __name__ == "__main__":
    main()
