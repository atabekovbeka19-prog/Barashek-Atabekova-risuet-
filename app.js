document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);
  // ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК
  document.querySelectorAll("nav button[data-tab]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(tab => {
        tab.classList.remove("active");
      });
      $(button.dataset.tab).classList.add("active");
    });
  });
  // СОЗДАНИЕ РАСКРАСКИ
  const upload = $("number-image");
  const preview = $("number-preview");
  const ctx = preview.getContext("2d");
  let originalImage = null;
  let regions = [];
  let selectedColor = 0;
  upload.addEventListener("change", event => {
    const file = event.target.files[0];
    if (!file) return;
    const image = new Image();
    image.onload = () => {
      originalImage = image;
      preview.width = Math.min(image.width, 700);
      preview.height = Math.round(
        image.height * preview.width / image.width
      );
      ctx.drawImage(image, 0, 0, preview.width, preview.height);
    };
    image.src = URL.createObjectURL(file);
  });
  $("make-palette").addEventListener("click", () => {
    if (!originalImage) {
      alert("Сначала выбери фотографию!");
      return;
    }
    const count = Number($("number-style").value);
    const temp = document.createElement("canvas");
    temp.width = preview.width;
    temp.height = preview.height;
    const tctx = temp.getContext("2d");
    tctx.drawImage(originalImage, 0, 0, temp.width, temp.height);
    const data = tctx.getImageData(0, 0, temp.width, temp.height);
    const pixels = data.data;
    const palette = [];
    for (let i = 0; i < count; i++) {
      palette.push({
        r: Math.round(i * 255 / Math.max(1, count - 1)),
        g: Math.round(i * 255 / Math.max(1, count - 1)),
        b: Math.round(i * 255 / Math.max(1, count - 1))
      });
    }
    regions = [];
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      let best = 0;
      let distance = Infinity;
      palette.forEach((color, index) => {
        const d =
          (r - color.r) ** 2 +
          (g - color.g) ** 2 +
          (b - color.b) ** 2;
        if (d < distance) {
          distance = d;
          best = index;
        }
      });
      regions.push(best);
      pixels[i] = 255;
      pixels[i + 1] = 255;
      pixels[i + 2] = 255;
      pixels[i + 3] = 255;
    }
    tctx.putImageData(data, 0, 0);
    // Рисуем границы между разными участками
    const output = ctx.createImageData(temp.width, temp.height);
    const source = tctx.getImageData(0, 0, temp.width, temp.height);
    for (let y = 0; y < temp.height; y++) {
      for (let x = 0; x < temp.width; x++) {
        const pos = y * temp.width + x;
        const p = pos * 4;
        const value = regions[pos];
        let edge = false;
        if (x > 0 && regions[pos - 1] !== value) edge = true;
        if (y > 0 && regions[pos - temp.width] !== value) edge = true;
        const shade = edge ? 0 : 255;
        output.data[p] = shade;
        output.data[p + 1] = shade;
        output.data[p + 2] = shade;
        output.data[p + 3] = 255;
      }
    }
    ctx.putImageData(output, 0, 0);
    const paletteBox = $("number-palette");
    const list = $("number-list");
    paletteBox.innerHTML = "";
    list.innerHTML = "";
    palette.forEach((color, index) => {
      const hex = "#" + [color.r, color.g, color.b]
        .map(v => v.toString(16).padStart(2, "0"))
        .join("");
      const button = document.createElement("button");
      button.textContent = "Цвет " + (index + 1);
      button.style.background = hex;
      button.style.color = index < count / 2 ? "black" : "white";
      button.addEventListener("click", () => {
        selectedColor = index;
        alert("Выбран цвет №" + (index + 1));
      });
      paletteBox.appendChild(button);
      const item = document.createElement("p");
      item.textContent = (index + 1) + " — " + hex;
      list.appendChild(item);
    });
  });
  $("save-palette").addEventListener("click", () => {
    saveImage(preview, "Раскраска");
  });
  // КАТАЛОГ ЦВЕТОВ
  function renderCatalog() {
    const items = JSON.parse(localStorage.getItem("markers") || "[]");
    const box = $("catalog-list");
    box.innerHTML = "";
    items.forEach(item => {
      const div = document.createElement("div");
      div.textContent = item.name;
      div.style.background = item.color;
      div.style.padding = "12px";
      div.style.borderRadius = "10px";
      box.appendChild(div);
    });
  }
  $("add-marker").addEventListener("click", () => {
    const name = $("marker-name").value.trim();
    const color = $("marker-color").value;
    if (!name) {
      alert("Напиши название цвета");
      return;
    }
    const items = JSON.parse(localStorage.getItem("markers") || "[]");
    items.push({ name, color });
    localStorage.setItem("markers", JSON.stringify(items));
    $("marker-name").value = "";
    renderCatalog();
  });
  renderCatalog();
  // СВОБОДНОЕ РИСОВАНИЕ
  const canvas = $("canvas");
  const brush = canvas.getContext("2d");
  let drawing = false;
  let erasing = false;
  let history = [];
  function saveHistory() {
    history.push(canvas.toDataURL());
    if (history.length > 20) history.shift();
  }
  saveHistory();
  function position(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.width / rect.width,
      y: (event.clientY - rect.top) * canvas.height / rect.height
    };
  }
  canvas.addEventListener("pointerdown", event => {
    drawing = true;
    saveHistory();
    const p = position(event);
    brush.beginPath();
    brush.moveTo(p.x, p.y);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!drawing) return;
    const p = position(event);
    brush.lineWidth = Number($("brush-size").value);
    brush.lineCap = "round";
    brush.lineJoin = "round";
    brush.strokeStyle = erasing ? "white" : $("brush-color").value;
    brush.lineTo(p.x, p.y);
    brush.stroke();
  });
  function stopDrawing() {
    drawing = false;
    brush.beginPath();
  }
  canvas.addEventListener("pointerup", stopDrawing);
  canvas.addEventListener("pointercancel", stopDrawing);
  $("eraser").addEventListener("click", () => {
    erasing = !erasing;
    $("eraser").textContent = erasing ? "Ластик включён" : "Ластик";
  });
  $("undo").addEventListener("click", () => {
    if (history.length < 2) return;
    history.pop();
    const image = new Image();
    image.onload = () => {
      brush.clearRect(0, 0, canvas.width, canvas.height);
      brush.drawImage(image, 0, 0);
    };
    image.src = history[history.length - 1];
  });
  $("clear-canvas").addEventListener("click", () => {
    if (!confirm("Очистить рисунок?")) return;
    saveHistory();
    brush.clearRect(0, 0, canvas.width, canvas.height);
  });
  $("download-drawing").addEventListener("click", () => {
    const link = document.createElement("a");
    link.download = "barashek-risunok.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  });
  $("save-drawing").addEventListener("click", () => {
    saveImage(canvas, "Мой рисунок");
  });
  // СОХРАНЕНИЕ РАБОТ
  function saveImage(source, title) {
    const saved = JSON.parse(localStorage.getItem("saved") || "[]");
    try {
      saved.push({
        title,
        image: source.toDataURL("image/png")
      });
      localStorage.setItem("saved", JSON.stringify(saved));
      renderSaved();
      alert("Работа сохранена! ❤️");
    } catch (error) {
      alert("Не удалось сохранить. Возможно, закончилось место в памяти телефона.");
    }
  }
  function renderSaved() {
    const saved = JSON.parse(localStorage.getItem("saved") || "[]");
    const box = $("saved-list");
    box.innerHTML = "";
    saved.forEach(item => {
      const div = document.createElement("div");
      const title = document.createElement("p");
      const image = document.createElement("img");
      title.textContent = item.title;
      image.src = item.image;
      image.style.width = "100%";
      div.append(title, image);
      box.appendChild(div);
    });
  }
  renderSaved();
  // БАРАШЕК-ПОМОЩНИК
  function sendMessage() {
    const input = $("chat-input");
    const message = input.value.trim();
    if (!message) return;
    const box = $("chat-messages");
    const user = document.createElement("p");
    user.textContent = "😊 Ты: " + message;
    box.appendChild(user);
    const answer = document.createElement("p");
    answer.textContent = "🐑 Барашек: " + getAnswer(message);
    box.appendChild(answer);
    input.value = "";
    box.scrollTop = box.scrollHeight;
  }
  function getAnswer(message) {
    const text = message.toLowerCase();
    if (text.includes("привет")) return "Привет! Давай сегодня создадим красивую картинку! 🎨";
    if (text.includes("цвет")) return "Попробуй сочетать розовый, голубой и жёлтый!";
    if (text.includes("фото")) return "Открой раздел «Раскраска» и выбери фотографию из галереи.";
    if (text.includes("спасибо")) return "Всегда рад помочь! ❤️";
    if (text.includes("помоги")) return "Сначала выбери фотографию, затем нажми «Создать раскраску».";
    return "Как интересно! Расскажи мне ещё. Я всегда рад рисовать с тобой! 🐑";
  }
  $("chat-send").addEventListener("click", sendMessage);
  $("chat-input").addEventListener("keydown", event => {
    if (event.key === "Enter") sendMessage();
  });
});