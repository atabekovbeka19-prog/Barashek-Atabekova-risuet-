document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);

  // Переключение разделов
  document.querySelectorAll("nav button[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(tab => tab.classList.remove("active"));
      const section = $(button.dataset.tab);
      if (section) section.classList.add("active");
    });
  });

  // Вспомогательные функции
  const make = (tag, text) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const saveData = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      alert("Недостаточно места для сохранения. Попробуй удалить старые работы.");
    }
  };

  const loadData = key => {
    try {
      return JSON.parse(localStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  };

  // 1. Раскраска по номерам
  const upload = $("number-image");
  const preview = $("number-preview");
  const paletteBox = $("number-palette");
  const numberList = $("number-list");
  const makePalette = $("make-palette");
  const savePalette = $("save-palette");

  let originalImage = null;
  let numberCanvas = null;
  let numberCtx = null;
  let regions = [];
  let colors = [];
  let painted = new Set();

  function prepareCanvas() {
    if (!preview) return null;

    if (preview.tagName === "CANVAS") return preview;

    let canvas = preview.querySelector("canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      preview.appendChild(canvas);
    }
    return canvas;
  }

  if (upload) {
    upload.addEventListener("change", () => {
      const file = upload.files && upload.files[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        alert("Выбери фотографию.");
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          originalImage = img;
          regions = [];
          painted.clear();
          if (paletteBox) paletteBox.replaceChildren();
          if (numberList) numberList.replaceChildren();

          numberCanvas = prepareCanvas();
          if (!numberCanvas) return;

          const scale = Math.min(1, 420 / Math.max(img.width, img.height));
          numberCanvas.width = Math.max(1, Math.round(img.width * scale));
          numberCanvas.height = Math.max(1, Math.round(img.height * scale));

          numberCtx = numberCanvas.getContext("2d", { willReadFrequently: true });
          numberCtx.drawImage(img, 0, 0, numberCanvas.width, numberCanvas.height);

          if (makePalette) makePalette.disabled = false;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function quantizeColor(r, g, b, levels) {
    const step = 256 / levels;
    return [
      Math.min(255, Math.round(Math.floor(r / step) * step + step / 2)),
      Math.min(255, Math.round(Math.floor(g / step) * step + step / 2)),
      Math.min(255, Math.round(Math.floor(b / step) * step + step / 2))
    ];
  }

  function colorDistance(a, b) {
    return (a[0] - b[0]) ** 2 +
           (a[1] - b[1]) ** 2 +
           (a[2] - b[2]) ** 2;
  }

  function createNumbering() {
    if (!originalImage || !numberCanvas || !numberCtx) {
      alert("Сначала загрузи фотографию.");
      return;
    }

    const style = $("number-style");
    const levels = style && style.value === "simple" ? 3 : 5;

    const w = numberCanvas.width;
    const h = numberCanvas.height;
    const image = numberCtx.getImageData(0, 0, w, h);
    const data = image.data;
    const pixels = new Array(w * h);
    const palette = new Map();

    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      const rgb = quantizeColor(data[p], data[p + 1], data[p + 2], levels);
      const key = rgb.join(",");
      pixels[i] = key;
      if (!palette.has(key)) palette.set(key, rgb);
    }

    colors = Array.from(palette.values()).slice(0, 25);
    const colorNumbers = new Map();
    colors.forEach((color, i) => colorNumbers.set(color.join(","), i + 1));

    const ids = new Int32Array(w * h);
    ids.fill(-1);
    regions = [];
    let regionId = 0;

    // Находим связанные области одного цвета
    for (let start = 0; start < pixels.length; start++) {
      if (ids[start] !== -1) continue;

      const colorKey = pixels[start];
      const stack = [start];
      const cells = [];
      ids[start] = regionId;

      while (stack.length) {
        const current = stack.pop();
        cells.push(current);

        const x = current % w;
        const y = Math.floor(current / w);
        const neighbors = [];

        if (x > 0) neighbors.push(current - 1);
        if (x < w - 1) neighbors.push(current + 1);
        if (y > 0) neighbors.push(current - w);
        if (y < h - 1) neighbors.push(current + w);

        for (const next of neighbors) {
          if (ids[next] === -1 && pixels[next] === colorKey) {
            ids[next] = regionId;
            stack.push(next);
          }
        }
      }

      if (cells.length >= 3) {
        regions.push({
          id: regionId,
          cells,
          color: colorNumbers.get(colorKey) || 1,
          painted: false
        });
      }

      regionId++;
    }

    numberCanvas.dataset.regionWidth = w;
    numberCanvas.dataset.regionHeight = h;
    numberCanvas.dataset.regionIds = "";
    window.coloringRegionIds = ids;

    drawNumbering();
    showPalette();
  }

  function drawNumbering() {
    if (!numberCtx) return;

    const w = numberCanvas.width;
    const h = numberCanvas.height;
    const output = numberCtx.createImageData(w, h);
    const ids = window.coloringRegionIds;

    for (let i = 0; i < ids.length; i++) {
      const region = regions.find(r => r.id === ids[i]);
      const p = i * 4;

      if (region && region.painted) {
        const rgb = colors[region.color - 1];
        output.data[p] = rgb[0];
        output.data[p + 1] = rgb[1];
        output.data[p + 2] = rgb[2];
      } else {
        output.data[p] = 255;
        output.data[p + 1] = 255;
        output.data[p + 2] = 255;
      }
      output.data[p + 3] = 255;
    }

    numberCtx.putImageData(output, 0, 0);

    numberCtx.strokeStyle = "#777";
    numberCtx.lineWidth = 1;
    numberCtx.font = "10px Arial";
    numberCtx.textAlign = "center";
    numberCtx.textBaseline = "middle";

    for (const region of regions) {
      if (region.painted) continue;

      const cells = region.cells;
      const center = cells[Math.floor(cells.length / 2)];
      const x = center % w;
      const y = Math.floor(center / w);

      numberCtx.fillStyle = "#222";
      numberCtx.fillText(String(region.color), x, y);
    }
  }

  function showPalette() {
    if (paletteBox) paletteBox.replaceChildren();
    if (numberList) numberList.replaceChildren();

    colors.forEach((color, i) => {
      const number = i + 1;
      const rgb = `rgb(${color.join(",")})`;

      if (paletteBox) {
        const swatch = make("button", String(number));
        swatch.style.background = rgb;
        swatch.style.color = "#111";
        swatch.title = `Цвет ${number}`;
        swatch.addEventListener("click", () => {
          alert(`Выбран цвет №${number}. Нажимай на область с этим номером на картинке.`);
        });
        paletteBox.appendChild(swatch);
      }

      if (numberList) {
        numberList.appendChild(make("span", `${number} — ${rgb}`));
      }
    });
  }

  if (makePalette) {
    makePalette.addEventListener("click", createNumbering);
  }

  if (numberCanvas) {
    numberCanvas.addEventListener("click", event => {
      if (!regions.length) return;

      const rect = numberCanvas.getBoundingClientRect();
      const x = Math.floor((event.clientX - rect.left) / rect.width * numberCanvas.width);
      const y = Math.floor((event.clientY - rect.top) / rect.height * numberCanvas.height);

      const ids = window.coloringRegionIds;
      const id = ids[y * numberCanvas.width + x];
      const region = regions.find(r => r.id === id);

      if (region) {
        region.painted = true;
        drawNumbering();
      }
    });
  }

  if (savePalette) {
    savePalette.addEventListener("click", () => {
      if (!numberCanvas || !regions.length) {
        alert("Сначала создай раскраску.");
        return;
      }

      const saved = loadData("barashek-saved");
      saved.push({
        name: "Раскраска по номерам",
        image: numberCanvas.toDataURL("image/png"),
        date: new Date().toLocaleDateString()
      });
      saveData("barashek-saved", saved);
      renderSaved();
      alert("Раскраска сохранена!");
    });
  }

  // 2. Каталог цветов
  const catalogList = $("catalog-list");
  const markerName = $("marker-name");
  const markerColor = $("marker-color");
  const addMarker = $("add-marker");

  let markers = loadData("barashek-markers");

  function renderMarkers() {
    if (!catalogList) return;
    catalogList.replaceChildren();

    markers.forEach((marker, index) => {
      const item = make("div");
      item.style.padding = "10px";
      item.style.border = "1px solid #ddd";
      item.style.borderRadius = "10px";

      const swatch = make("span", "● ");
      swatch.style.color = marker.color;
      item.append(swatch, make("strong", marker.name));

      const remove = make("button", "Удалить");
      remove.style.marginLeft = "10px";
      remove.addEventListener("click", () => {
        markers.splice(index, 1);
        saveData("barashek-markers", markers);
        renderMarkers();
      });

      item.appendChild(remove);
      catalogList.appendChild(item);
    });
  }

  if (addMarker) {
    addMarker.addEventListener("click", () => {
      const name = markerName && markerName.value.trim();
      const color = markerColor && markerColor.value;

      if (!name) {
        alert("Напиши название цвета.");
        return;
      }

      markers.push({ name, color: color || "#ff0000" });
      saveData("barashek-markers", markers);
      markerName.value = "";
      renderMarkers();
    });
  }

  renderMarkers();

  // 3. Свободное рисование
  const drawingCanvas = $("canvas");
  const brushColor = $("brush-color");
  const brushSize = $("brush-size");
  const eraser = $("eraser");
  const undo = $("undo");
  const clearCanvas = $("clear-canvas");
  const download = $("download-drawing");
  const saveDrawing = $("save-drawing");

  let drawing = false;
  let erasing = false;
  let history = [];

  if (drawingCanvas) {
    const ctx = drawingCanvas.getContext("2d");
    drawingCanvas.width = 900;
    drawingCanvas.height = 650;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);

    function remember() {
      history.push(ctx.getImageData(0, 0, drawingCanvas.width, drawingCanvas.height));
      if (history.length > 15) history.shift();
    }

    function point(event) {
      const rect = drawingCanvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * drawingCanvas.width / rect.width,
        y: (event.clientY - rect.top) * drawingCanvas.height / rect.height
      };
    }

    drawingCanvas.addEventListener("pointerdown", event => {
      drawing = true;
      remember();
      const p = point(event);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      drawingCanvas.setPointerCapture(event.pointerId);
    });

    drawingCanvas.addEventListener("pointermove", event => {
      if (!drawing) return;
      const p = point(event);

      ctx.lineWidth = Number(brushSize?.value || 8);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = erasing ? "#ffffff" : (brushColor?.value || "#000000");
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });

    drawingCanvas.addEventListener("pointerup", () => {
      drawing = false;
      ctx.closePath();
    });

    drawingCanvas.addEventListener("pointercancel", () => {
      drawing = false;
    });

    if (eraser) {
      eraser.addEventListener("click", () => {
        erasing = !erasing;
        eraser.textContent = erasing ? "Карандаш" : "Ластик";
      });
    }

    if (undo) {
      undo.addEventListener("click", () => {
        const previous = history.pop();
        if (previous) ctx.putImageData(previous, 0, 0);
      });
    }

    if (clearCanvas) {
      clearCanvas.addEventListener("click", () => {
        remember();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, drawingCanvas.width, drawingCanvas.height);
      });
    }

    if (download) {
      download.addEventListener("click", () => {
        const link = document.createElement("a");
        link.download = "barashek-risunok.png";
        link.href = drawingCanvas.toDataURL("image/png");
        link.click();
      });
    }

    if (saveDrawing) {
      saveDrawing.addEventListener("click", () => {
        const saved = loadData("barashek-saved");
        saved.push({
          name: "Мой рисунок",
          image: drawingCanvas.toDataURL("image/png"),
          date: new Date().toLocaleDateString()
        });
        saveData("barashek-saved", saved);
        renderSaved();
        alert("Рисунок сохранён!");
      });
    }
  }

  // 4. Сохранённые работы
  const savedList = $("saved-list");

  function renderSaved() {
    if (!savedList) return;
    savedList.replaceChildren();

    const saved = loadData("barashek-saved");

    if (!saved.length) {
      savedList.appendChild(make("p", "Пока здесь нет рисунков."));
      return;
    }

    saved.forEach((item, index) => {
      const card = make("div");
      card.style.width = "min(100%, 260px)";
      card.style.padding = "10px";
      card.style.border = "1px solid #ddd";
      card.style.borderRadius = "12px";

      const image = make("img");
      image.src = item.image;
      image.alt = item.name;
      image.style.width = "100%";

      card.append(image, make("p", item.name), make("small", item.date || ""));

      const remove = make("button", "Удалить");
      remove.addEventListener("click", () => {
        const list = loadData("barashek-saved");
        list.splice(index, 1);
        saveData("barashek-saved", list);
        renderSaved();
      });

      card.appendChild(remove);
      savedList.appendChild(card);
    });
  }

  renderSaved();

  // 5. Барашек-помощник
  const chatMessages = $("chat-messages");
  const chatInput = $("chat-input");
  const chatSend = $("chat-send");

  function addMessage(who, message) {
    if (!chatMessages) return;

    const bubble = make("p");
    bubble.style.padding = "10px";
    bubble.style.borderRadius = "12px";
    bubble.style.background = who === "Ты" ? "#f6d9b8" : "#fff0d9";
    bubble.textContent = `${who}: ${message}`;
    chatMessages.appendChild(bubble);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function sheepReply(message) {
    const text = message.toLowerCase();

    if (text.includes("привет") || text.includes("здравств")) {
      return "Беее! Привет! Давай сегодня нарисуем что-нибудь красивое! 🐑";
    }
    if (text.includes("цвет")) {
      return "Попробуй сочетать тёплые и холодные цвета. Так рисунок станет интереснее!";
    }
    if (text.includes("фото") || text.includes("картин")) {
      return "Загрузи фотографию в разделе «По номерам», и приложение попробует сделать из неё раскраску.";
    }
    if (text.includes("рисова") || text.includes("кист")) {
      return "Выбери цвет и толщину кисти, а потом рисуй пальцем на холсте!";
    }
    if (text.includes("спасибо")) {
      return "Всегда пожалуйста! Беее! ❤️";
    }
    if (text.includes("помощ") || text.includes("как")) {
      return "Сначала выбери раздел сверху. Для фотографии открой «По номерам», для свободного рисунка — «Рисование».";
    }

    return "Беее! Я пока учусь отвечать. Но могу подсказать про цвета, фотографии и рисование! 🐑";
  }

  function sendMessage() {
    if (!chatInput || !chatInput.value.trim()) return;

    const message = chatInput.value.trim();
    addMessage("Ты", message);
    chatInput.value = "";

    setTimeout(() => addMessage("Барашек", sheepReply(message)), 250);
  }

  if (chatSend) chatSend.addEventListener("click", sendMessage);

  if (chatInput) {
    chatInput.addEventListener("keydown", event => {
      if (event.key === "Enter") sendMessage();
    });
  }

  if (chatMessages && !chatMessages.children.length) {
    addMessage("Барашек", "Беее! Привет! Я твой помощник. Чем займёмся? 🐑");
  }
});