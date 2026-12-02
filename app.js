
const imageInput = document.getElementById("number-image");
const preview = document.getElementById("number-preview");
const numberList = document.getElementById("number-list");
const styleSelect = document.getElementById("number-style");
const makeButton = document.getElementById("make-palette");
const paletteBox = document.getElementById("number-palette");
const saveButton = document.getElementById("save-palette");

let sourceImage = null;
let generatedCanvas = null;
let generatedPalette = [];

if (imageInput) {
  imageInput.addEventListener("change", () => {
    const file = imageInput.files?.[0];
    if (!file) return;

    const image = new Image();
    image.onload = () => {
      sourceImage = image;
      preview.innerHTML = "";
      preview.appendChild(image);
      image.style.maxWidth = "100%";
      image.style.height = "auto";
    };
    image.src = URL.createObjectURL(file);
  });
}

function colorDistance(a, b) {
  return Math.sqrt(
    (a[0] - b[0]) ** 2 +
    (a[1] - b[1]) ** 2 +
    (a[2] - b[2]) ** 2
  );
}

function makeColorKey(r, g, b) {
  return `${Math.round(r / 32)},${Math.round(g / 32)},${Math.round(b / 32)}`;
}

function generateColoring() {
  if (!sourceImage) {
    alert("Сначала загрузи картинку 🐑");
    return;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const maxSide = 500;
  const scale = Math.min(
    1,
    maxSide / Math.max(sourceImage.width, sourceImage.height)
  );

  canvas.width = Math.max(1, Math.round(sourceImage.width * scale));
  canvas.height = Math.max(1, Math.round(sourceImage.height * scale));

  ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = imageData.data;

  const colorMap = new Map();
  const pixelKeys = [];

  for (let i = 0; i < pixels.length; i += 4) {
    const key = makeColorKey(pixels[i], pixels[i + 1], pixels[i + 2]);
    pixelKeys.push(key);

    if (!colorMap.has(key)) {
      colorMap.set(key, {
        r: pixels[i],
        g: pixels[i + 1],
        b: pixels[i + 2],
        count: 0
      });
    }
    colorMap.get(key).count++;
  }

  const maxColors = Number(styleSelect?.value) || 12;
  const sortedColors = [...colorMap.entries()]
    .sort((a, b) => b[1].count - a[1].count);

  const chosen = sortedColors.slice(0, maxColors).map(([key, c]) => ({
    key,
    r: c.r,
    g: c.g,
    b: c.b
  }));

  const palette = chosen.map((c, i) => ({
    number: i + 1,
    color: `rgb(${c.r}, ${c.g}, ${c.b})`,
    rgb: [c.r, c.g, c.b]
  }));

  const assignments = new Map();

  for (const [key, c] of colorMap) {
    let best = 0;
    let bestDistance = Infinity;

    chosen.forEach((target, index) => {
      const distance = colorDistance(
        [c.r, c.g, c.b],
        [target.r, target.g, target.b]
      );

      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });

    assignments.set(key, best);
  }

  const result = ctx.createImageData(canvas.width, canvas.height);
  const labels = new Uint8Array(canvas.width * canvas.height);

  for (let p = 0; p < pixelKeys.length; p++) {
    const paletteIndex = assignments.get(pixelKeys[p]);
    const color = chosen[paletteIndex];
    const i = p * 4;

    result.data[i] = color.r;
    result.data[i + 1] = color.g;
    result.data[i + 2] = color.b;
    result.data[i + 3] = 255;

    labels[p] = paletteIndex + 1;
  }

  ctx.putImageData(result, 0, 0);

  // Добавляем границы между соседними областями.
  const output = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = output.data;

  for (let y = 1; y < canvas.height - 1; y++) {
    for (let x = 1; x < canvas.width - 1; x++) {
      const p = y * canvas.width + x;
      const label = labels[p];

      if (
        labels[p - 1] !== label ||
        labels[p + 1] !== label ||
        labels[p - canvas.width] !== label ||
        labels[p + canvas.width] !== label
      ) {
        const i = p * 4;
        data[i] = 40;
        data[i + 1] = 40;
        data[i + 2] = 40;
      }
    }
  }

  ctx.putImageData(output, 0, 0);

  generatedCanvas = canvas;
  generatedPalette = palette;

  preview.innerHTML = "";
  canvas.style.width = "100%";
  canvas.style.height = "auto";
  preview.appendChild(canvas);

  if (numberList) {
    numberList.innerHTML = palette.map(item => `
      <div class="number-color">
        <span>${item.number}</span>
        <span style="display:inline-block;width:28px;height:28px;
          background:${item.color};border:1px solid #aaa;
          border-radius:6px;vertical-align:middle"></span>
        <span>${item.color}</span>
      </div>
    `).join("");
  }

  if (paletteBox) paletteBox.hidden = false;
}

if (makeButton) {
  makeButton.addEventListener("click", generateColoring);
}

if (saveButton) {
  saveButton.addEventListener("click", () => {
    if (!generatedCanvas) {
      alert("Сначала создай раскраску!");
      return;
    }

    const link = document.createElement("a");
    link.download = "barashek-coloring.png";
    link.href = generatedCanvas.toDataURL("image/png");
    link.click();
  });
}
