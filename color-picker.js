
(() => {
  "use strict";

  /* ==================================================
     MUSIC SESSION HUB
     COLOR PICKER — COMPLETE CONTROLLER

     BASIC:
       Color Chooser
       Pick from the entire screen
       HEX, RGB, HSV, HSL
       16-color palette
       Copy, Export, Reset
       Local Storage

     PREMIUM:
       CMYK
       Inspect Color from Image
       Image magnifier
       Fullscreen image inspection
     ================================================== */

  const $ = id => document.getElementById("cp-" + id);

  /* ==================================================
     SPOTIFY PLAN
     ================================================== */

  const plan = window.MUSIC_SESSION_PLAN || {};

  const SPOTIFY_PREMIUM =
    plan.SPOTIFY_PREMIUM === true;

  const PLATINUM =
    SPOTIFY_PREMIUM && plan.PLATINUM === true;

  /* ==================================================
     CONFIGURATION
     ================================================== */

  const STORAGE_KEY = "musicSessionColorPicker.v1";

  const PALETTE_LIMIT = 16;

  const DEFAULT_COLOR = "#4287F5";

  const MAX_IMAGE_DIMENSION = 8192;

  const MAX_IMAGE_PIXELS = 32000000;

  /* ==================================================
     UTILITY FUNCTIONS
     ================================================== */

  const clamp = (n, min, max) =>
    Math.max(min, Math.min(max, n));

  const normalizeHue = n =>
    ((n % 360) + 360) % 360;

  const round = n =>
    Math.round(n * 100) / 100;

  const validHex = value =>
    typeof value === "string" &&
    /^#[0-9a-f]{6}$/i.test(value);

  /* ==================================================
     RGB TO HEX
     ================================================== */

  function toHex(rgb) {

    return "#" + rgb.map(value =>
      Math.round(clamp(value, 0, 255))
        .toString(16)
        .padStart(2, "0")
    ).join("").toUpperCase();

  }

  /* ==================================================
     HEX TO RGB
     ================================================== */

  function fromHex(hex) {

    return [1, 3, 5].map(index =>
      parseInt(hex.slice(index, index + 2), 16)
    );

  }

  /* ==================================================
     RGB TO HSV
     ================================================== */

  function rgbHSV(rgb, fallback = 0) {

    const [r, g, b] =
      rgb.map(value => value / 255);

    const max = Math.max(r, g, b);

    const min = Math.min(r, g, b);

    const delta = max - min;

    const h = !delta

      ? fallback

      : 60 * (
          max === r

            ? (g - b) / delta

            : max === g

              ? (b - r) / delta + 2

              : (r - g) / delta + 4
        );

    return [
      normalizeHue(h),

      max ? delta / max * 100 : 0,

      max * 100
    ];

  }

  /* ==================================================
     HSV TO RGB
     ================================================== */

  function hsvRGB([h, s, v]) {

    h = normalizeHue(h) / 60;

    s /= 100;

    v /= 100;

    const c = v * s;

    const x =
      c * (1 - Math.abs(h % 2 - 1));

    const m = v - c;

    const values = [
      [c, x, 0],
      [x, c, 0],
      [0, c, x],
      [0, x, c],
      [x, 0, c],
      [c, 0, x]
    ];

    return values[Math.floor(h)]
      .map(value => (value + m) * 255);

  }

  /* ==================================================
     HSV TO HSL
     ================================================== */

  function hsvHSL([h, s, v]) {

    const l =
      v / 100 * (1 - s / 200);

    return [
      h,

      l === 0 || l === 1

        ? 0

        : clamp(
            (v / 100 - l) /
            Math.min(l, 1 - l) * 100,
            0,
            100
          ),

      l * 100
    ];

  }

  /* ==================================================
     HSL TO HSV
     ================================================== */

  function hslHSV([h, s, l]) {

    s /= 100;

    l /= 100;

    const v =
      l + s * Math.min(l, 1 - l);

    return [
      h,

      v ? 200 * (1 - l / v) : 0,

      v * 100
    ];

  }

  /* ==================================================
     RGB TO CMYK
     ================================================== */

  function rgbCMYK(rgb) {

    const k =
      1 - Math.max(...rgb) / 255;

    return [

      ...rgb.map(value =>

        k === 1

          ? 0

          : clamp(
              (
                1 - value / 255 - k
              ) / (1 - k) * 100,
              0,
              100
            )
      ),

      k * 100

    ];

  }

  /* ==================================================
     CMYK TO RGB
     ================================================== */

  function cmykRGB(values) {

    const [c, m, y, k] =
      values.map(value => value / 100);

    return [c, m, y].map(value =>
      255 * (1 - value) * (1 - k)
    );

  }

  /* ==================================================
     INITIAL STATE
     ================================================== */

  let hex = DEFAULT_COLOR;

  let hsv = rgbHSV(fromHex(hex));

  let palette = [];

  let mode = "chooser";

  /* ==================================================
     RESTORE LOCAL STORAGE
     ================================================== */

  try {

    const saved = JSON.parse(
      localStorage.getItem(STORAGE_KEY) || "{}"
    );

    if (validHex(saved.hex)) {

      hex = saved.hex.toUpperCase();

      hsv = rgbHSV(fromHex(hex));

    }

    if (Array.isArray(saved.palette)) {

      palette = [
        ...new Set(
          saved.palette
            .filter(validHex)
            .map(value => value.toUpperCase())
        )
      ].slice(0, PALETTE_LIMIT);

    }

  } catch (_) {

    // Use default settings if storage is unavailable.

  }

  /* ==================================================
     STATUS MESSAGES
     ================================================== */

  function status(message) {

    $("status").textContent = message;

  }

  /* ==================================================
     SAVE LOCAL STORAGE
     ================================================== */

  function save() {

    try {

      localStorage.setItem(
        STORAGE_KEY,

        JSON.stringify({
          hex,
          palette
        })
      );

    } catch (_) {

      status(
        "Browser storage unavailable. Changes last for this visit."
      );

    }

  }

  /* ==================================================
     SPOTIFY PLAN DISPLAY
     ================================================== */

  $("plan").textContent = PLATINUM

    ? "Premium Platinum"

    : SPOTIFY_PREMIUM

      ? "Premium"

      : "Free";

  $("plan").style.setProperty(
    "--plan-color",

    PLATINUM

      ? "#f3ff46"

      : SPOTIFY_PREMIUM

        ? "#1ed760"

        : "#b3b3b3"
  );

  /* ==================================================
     PREMIUM FEATURE GATING

     CMYK:
       Completely hidden for Free.

     IMAGE CHOOSER:
       Visible but disabled for Free.

     SCREEN EYEDROPPER:
       Basic feature for all plans.
     ================================================== */

  $("cmyk-section").hidden =
    !SPOTIFY_PREMIUM;

  $("cmyk").disabled =
    !SPOTIFY_PREMIUM;

  document.querySelector(
    '[data-copy="cmyk"]'
  ).disabled = !SPOTIFY_PREMIUM;

  $("image-tab").disabled =
    !SPOTIFY_PREMIUM;

  $("image-tab").setAttribute(
    "aria-disabled",
    String(!SPOTIFY_PREMIUM)
  );

  $("lock").hidden =
    SPOTIFY_PREMIUM;

  if (!SPOTIFY_PREMIUM) {

    $("image-tab").title =
      "Spotify Premium is required.";

    $("cmyk").value = "";

  }

  /* ==================================================
     RENDER CURRENT COLOR
     ================================================== */

  function render() {

    const rgb = fromHex(hex);

    const [h, s, v] = hsv;

    const [hh, hs, l] = hsvHSL(hsv);

    /* Selected color preview */

    $("swatch").style.backgroundColor = hex;

    $("image-swatch").style.backgroundColor = hex;

    $("swatch").setAttribute(
      "aria-label",
      "Selected color " + hex
    );

    $("image-swatch").setAttribute(
      "aria-label",
      "Selected color " + hex
    );

    /* Saturation and brightness gradient */

    $("plane").style.backgroundColor =
      `hsl(${h}, 100%, 50%)`;

    /* Position indicator */

    $("point").style.left = s + "%";

    $("point").style.top =
      (100 - v) + "%";

    /* Hue slider */

    $("hue").value =
      Math.min(h, 359.9);

    $("hue").style.setProperty(
      "--cp-hue",

      `hsl(${h}, 100%, 50%)`
    );

    $("hue-value").textContent =
      round(h) + "°";

    /* HEX */

    $("hex").value = hex;

    /* RGB */

    $("rgb").value =
      rgb.join(", ");

    /* HSV */

    $("hsv").value =
      `${round(h)}°, ${round(s)}%, ${round(v)}%`;

    /* HSL */

    $("hsl").value =
      `${round(hh)}°, ${round(hs)}%, ${round(l)}%`;

    /* Premium CMYK */

    if (SPOTIFY_PREMIUM) {

      $("cmyk").value = rgbCMYK(rgb)
        .map(value => round(value) + "%")
        .join(", ");

    }

  }

  /* ==================================================
     UPDATE SELECTED COLOR USING HEX
     ================================================== */

  function setHex(value) {

    if (!validHex(value)) return;

    hex = value.toUpperCase();

    hsv = rgbHSV(
      fromHex(hex),
      hsv[0]
    );

    render();

    save();

  }

  /* ==================================================
     UPDATE SELECTED COLOR USING HSV
     ================================================== */

  function setHSV(h, s, v) {

    if (![h, s, v].every(Number.isFinite)) {

      return;

    }

    hsv = [
      normalizeHue(h),
      clamp(s, 0, 100),
      clamp(v, 0, 100)
    ];

    hex = toHex(hsvRGB(hsv));

    render();

    save();

  }

  /* ==================================================
     MODE SELECTION

     CSS handles the responsive layout.
     JavaScript only changes the active mode.
     ================================================== */

  function selectMode(next) {

    if (
      next !== "chooser" &&
      next !== "image"
    ) {
      return;
    }

    if (
      next === "image" &&
      !SPOTIFY_PREMIUM
    ) {
      return;
    }

    mode = next;

    $("chooser").hidden =
      next !== "chooser";

    $("image").hidden =
      next !== "image";

    $("chooser-tab").setAttribute(
      "aria-pressed",

      String(next === "chooser")
    );

    $("image-tab").setAttribute(
      "aria-pressed",

      String(next === "image")
    );

    status("");

  }

  $("chooser-tab").onclick = () =>
    selectMode("chooser");

  $("image-tab").onclick = () =>
    selectMode("image");

  /* ==================================================
     HUE SLIDER
     ================================================== */

  $("hue").oninput = event => {

    setHSV(
      Number(event.target.value),
      hsv[1],
      hsv[2]
    );

  };

  /* ==================================================
     SATURATION AND BRIGHTNESS SELECTION
     ================================================== */

  const plane = $("plane");

  function pickPlane(event) {

    const rect =
      plane.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const saturation =
      100 *
      (event.clientX - rect.left) /
      rect.width;

    const brightness =
      100 * (
        1 -
        (event.clientY - rect.top) /
        rect.height
      );

    setHSV(
      hsv[0],
      saturation,
      brightness
    );

  }

  /* ==================================================
     MOUSE, TOUCH AND STYLUS
     ================================================== */

  plane.addEventListener(
    "pointerdown",

    event => {

      if (event.button !== 0) return;

      event.preventDefault();

      plane.focus({ preventScroll: true });

      plane.setPointerCapture(
        event.pointerId
      );

      pickPlane(event);

    }
  );

  plane.addEventListener(
    "pointermove",

    event => {

      if (
        plane.hasPointerCapture(
          event.pointerId
        )
      ) {

        pickPlane(event);

      }

    }
  );

  function releasePlane(event) {

    if (
      plane.hasPointerCapture(
        event.pointerId
      )
    ) {

      plane.releasePointerCapture(
        event.pointerId
      );

    }

  }

  plane.addEventListener(
    "pointerup",
    releasePlane
  );

  plane.addEventListener(
    "pointercancel",
    releasePlane
  );

  /* ==================================================
     KEYBOARD GRADIENT CONTROLS
     ================================================== */

  plane.addEventListener(
    "keydown",

    event => {

      const steps = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1]
      };

      if (!steps[event.key]) return;

      event.preventDefault();

      const [a, b] = steps[event.key];

      const step =
        event.shiftKey ? 10 : 1;

      setHSV(
        hsv[0],

        hsv[1] + a * step,

        hsv[2] + b * step
      );

    }
  );

  /* ==================================================
     MANUAL COLOR MODEL INPUT
     ================================================== */

  function applyField(model) {

    if (
      model === "cmyk" &&
      !SPOTIFY_PREMIUM
    ) {
      return;
    }

    const value = $(model).value.trim();

    /* HEX */

    if (model === "hex") {

      let input = value.replace(/^#/, "");

      if (/^[0-9a-f]{3}$/i.test(input)) {

        input = input
          .split("")
          .map(character => character + character)
          .join("");

      }

      if (validHex("#" + input)) {

        setHex("#" + input);

        status("Color updated.");

        return;

      }

    } else {

      /* RGB / HSV / HSL / CMYK */

      const parts = value
        .replace(
          /^(rgb|hsv|hsl|cmyk)\s*\(/i,
          ""
        )
        .replace(/\)$/, "")
        .split(",");

      const numbers = parts.map(part => {

        const input = part
          .trim()
          .replace(/[°%]$/, "")
          .trim();

        return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/
          .test(input)

          ? Number(input)

          : NaN;

      });

      const maximum =

        model === "rgb"

          ? [255, 255, 255]

          : model === "cmyk"

            ? [100, 100, 100, 100]

            : [360, 100, 100];

      const valid =

        numbers.length === maximum.length &&

        numbers.every(
          (number, index) =>

            Number.isFinite(number) &&

            number >= 0 &&

            number <= maximum[index]
        );

      if (valid) {

        switch (model) {

          case "rgb":

            setHex(toHex(numbers));

            break;

          case "hsv":

            setHSV(...numbers);

            break;

          case "hsl":

            setHSV(...hslHSV(numbers));

            break;

          case "cmyk":

            if (SPOTIFY_PREMIUM) {

              setHex(
                toHex(cmykRGB(numbers))
              );

            }

            break;

        }

        status("Color updated.");

        return;

      }

    }

    render();

    status(
      "Invalid " +
      model.toUpperCase() +
      " value. Previous color restored."
    );

  }

  /* ==================================================
     COLOR MODEL INPUT EVENTS
     ================================================== */

  for (const model of [
    "hex",
    "rgb",
    "hsv",
    "hsl",
    "cmyk"
  ]) {

    if (
      model === "cmyk" &&
      !SPOTIFY_PREMIUM
    ) {
      continue;
    }

    $(model).addEventListener(
      "change",
      () => applyField(model)
    );

    $(model).addEventListener(
      "keydown",

      event => {

        if (event.key === "Enter") {

          event.preventDefault();

          event.target.blur();

        }

      }
    );

  }

  /* ==================================================
     PICK FROM THE ENTIRE SCREEN

     BASIC FEATURE — ALL SPOTIFY PLANS

     Native browser EyeDropper API
     ================================================== */

  const screenPickButton = $("screen-pick");

  const screenPickNote = $("screen-note");

  const screenPickSupported =
    window.isSecureContext &&
    typeof window.EyeDropper === "function";

  let screenPickerActive = false;

  let screenPickerAbort = null;

  let screenRequest = 0;

  /* Browser support */

  screenPickButton.disabled =
    !screenPickSupported;

  if (!screenPickSupported) {

    screenPickNote.textContent =

      "Screen color picking is unavailable in this browser. " +
      "Use a compatible desktop browser over HTTPS.";

    screenPickButton.title =
      "EyeDropper API is not supported.";

  } else {

    screenPickNote.textContent =

      "Select a color from anywhere on your screen. " +
      "Press Esc to cancel.";

    screenPickButton.title =
      "Pick a color from the entire screen.";

  }

  /* ==================================================
     SCREEN EYEDROPPER CONTROLLER
     ================================================== */

  screenPickButton.addEventListener(
    "click",

    async () => {

      if (
        !screenPickSupported ||
        screenPickerActive
      ) {
        return;
      }

      screenPickerActive = true;

      const token = ++screenRequest;

      const controller = new AbortController();

      screenPickerAbort = controller;

      screenPickButton.disabled = true;

      screenPickButton.setAttribute(
        "aria-busy",
        "true"
      );

      status(
        "Select a color from anywhere on your screen."
      );

      try {

        const eyeDropper =
          new window.EyeDropper();

        const result = await eyeDropper.open({
          signal: controller.signal
        });

        /* Ignore outdated selections after reset */

        if (token !== screenRequest) return;

        if (
          result &&
          validHex(result.sRGBHex)
        ) {

          const selectedColor =
            result.sRGBHex.toUpperCase();

          selectMode("chooser");

          setHex(selectedColor);

          status(
            "Selected " +
            selectedColor +
            " from the screen."
          );

        } else {

          status(
            "Unable to retrieve the selected color."
          );

        }

      } catch (error) {

        if (token !== screenRequest) return;

        if (error.name === "AbortError") {

          status(
            "Screen color selection cancelled."
          );

        } else {

          status(
            "Unable to open the screen color picker."
          );

          console.warn(
            "EyeDropper error:",
            error
          );

        }

      } finally {

        if (screenPickerAbort === controller) {

          screenPickerAbort = null;

          screenPickerActive = false;

          screenPickButton.disabled =
            !screenPickSupported;

          screenPickButton.removeAttribute(
            "aria-busy"
          );

        }

      }

    }
  );

  /* ==================================================
     COPY TO CLIPBOARD
     ================================================== */

  async function copy(text) {

    try {

      await navigator.clipboard.writeText(text);

      status("Copied " + text);

    } catch (_) {

      const textarea =
        document.createElement("textarea");

      textarea.value = text;

      textarea.style.position = "fixed";

      textarea.style.opacity = "0";

      textarea.style.pointerEvents = "none";

      document.body.append(textarea);

      textarea.select();

      try {

        status(
          document.execCommand("copy")

            ? "Copied " + text

            : "Clipboard unavailable."
        );

      } catch (_) {

        status("Clipboard unavailable.");

      } finally {

        textarea.remove();

      }

    }

  }

  /* ==================================================
     COPY INDIVIDUAL COLOR MODELS
     ================================================== */

  document.querySelectorAll("[data-copy]")

    .forEach(button => {

      button.onclick = () => {

        const model = button.dataset.copy;

        if (
          model === "cmyk" &&
          !SPOTIFY_PREMIUM
        ) {
          return;
        }

        const field = $(model);

        if (field) {

          copy(field.value);

        }

      };

    });

  /* ==================================================
     COLOR PALETTE
     BASIC FEATURE — MAXIMUM 16 COLORS
     ================================================== */

  function renderPalette() {

    $("count").textContent =
      `${palette.length} / ${PALETTE_LIMIT}`;

    $("add").disabled =
      palette.length >= PALETTE_LIMIT;

    $("add").textContent =

      palette.length >= PALETTE_LIMIT

        ? "Palette full (16/16)"

        : "＋ Add to palette";

    for (const id of [
      "copy-palette",
      "export",
      "clear"
    ]) {

      $(id).disabled = !palette.length;

    }

    const root = $("palette");

    root.replaceChildren();

    /* Empty palette */

    if (!palette.length) {

      const empty =
        document.createElement("div");

      empty.className = "cp-empty";

      empty.textContent =

        "No colors yet. Choose a color and add it to your palette.";

      root.append(empty);

    }

    /* Create palette items */

    for (const color of palette) {

      const item =
        document.createElement("div");

      item.className =
        "cp-palette-item";

      /* Color swatch */

      const swatch =
        document.createElement("button");

      swatch.type = "button";

      swatch.className =
        "cp-palette-color";

      swatch.style.backgroundColor =
        color;

      swatch.title =
        "Select " + color;

      swatch.setAttribute(
        "aria-label",
        "Select " + color
      );

      swatch.onclick = () => {

        setHex(color);

        status("Selected " + color);

      };

      /* HEX code */

      const code =
        document.createElement("span");

      code.className =
        "cp-palette-code";

      code.textContent =
        color;

      /* Buttons */

      const controls =
        document.createElement("div");

      controls.className =
        "cp-palette-controls";

      /* Copy */

      const copyButton =
        document.createElement("button");

      copyButton.type = "button";

      copyButton.className =
        "cp-button";

      copyButton.textContent =
        "Copy";

      copyButton.setAttribute(
        "aria-label",
        "Copy " + color
      );

      copyButton.onclick = () => {

        copy(color);

      };

      /* Remove */

      const removeButton =
        document.createElement("button");

      removeButton.type = "button";

      removeButton.className =
        "cp-button";

      removeButton.textContent =
        "Remove";

      removeButton.setAttribute(
        "aria-label",
        "Remove " + color
      );

      removeButton.onclick = () => {

        palette = palette.filter(
          value => value !== color
        );

        renderPalette();

        save();

        status(
          "Removed " + color + " from palette."
        );

      };

      controls.append(
        copyButton,
        removeButton
      );

      item.append(
        swatch,
        code,
        controls
      );

      root.append(item);

    }

  }

  /* ==================================================
     ADD COLOR TO PALETTE
     ================================================== */

  $("add").onclick = () => {

    if (palette.length >= PALETTE_LIMIT) {

      status(
        "Palette full. Remove a color before adding another."
      );

      return;

    }

    if (palette.includes(hex)) {

      status(
        "This color is already in your palette."
      );

      return;

    }

    palette.push(hex);

    renderPalette();

    save();

    status(
      "Added " + hex + " to palette."
    );

  };

  /* ==================================================
     CLEAR PALETTE
     ================================================== */

  $("clear").onclick = () => {

    palette = [];

    renderPalette();

    save();

    status("Palette cleared.");

  };

  /* ==================================================
     COPY ENTIRE PALETTE
     ================================================== */

  $("copy-palette").onclick = () => {

    if (!palette.length) return;

    copy(palette.join("\n"));

  };

  /* ==================================================
     EXPORT COLOR PALETTE
     ================================================== */

  $("export").onclick = () => {

    if (!palette.length) return;

    const blob = new Blob(
      [palette.join("\n") + "\n"],

      { type: "text/plain" }
    );

    const url =
      URL.createObjectURL(blob);

    const link =
      document.createElement("a");

    link.href = url;

    link.download =
      "music-session-palette.txt";

    document.body.append(link);

    link.click();

    link.remove();

    setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );

    status("Color palette export requested.");

  };

  /* ==================================================
     IMAGE COLOR PICKER
     SPOTIFY PREMIUM ONLY
     ================================================== */

  const canvas = $("canvas");

  const context = SPOTIFY_PREMIUM

    ? canvas.getContext(
        "2d",
        { willReadFrequently: true }
      )

    : null;

  const zoom = SPOTIFY_PREMIUM

    ? $("zoom").getContext("2d")

    : null;

  let imageLoaded = false;

  let imageRequest = 0;

  let pixelX = 0;

  let pixelY = 0;

  /* ==================================================
     REMOVE IMAGE
     ================================================== */

  function removeImage() {

    imageRequest++;

    imageLoaded = false;

    canvas.width = 1;

    canvas.height = 1;

    canvas.hidden = true;

    $("placeholder").hidden = false;

    $("lens").hidden = true;

    $("file").value = "";

    $("url").value = "";

    $("fullscreen").disabled = true;

    $("remove-image").disabled = true;

    pixelX = 0;

    pixelY = 0;

    if (
      document.fullscreenElement ===
      $("image-stage") &&

      document.exitFullscreen
    ) {

      document.exitFullscreen()
        .catch(() => {});

    }

  }

  /* ==================================================
     LOAD IMAGE
     ================================================== */

  function loadImage(source, remote = false) {

    if (!SPOTIFY_PREMIUM) return;

    if (!context || !zoom) {

      status(
        "Canvas image inspection is unavailable."
      );

      if (!remote) {

        URL.revokeObjectURL(source);

      }

      return;

    }

    const token = ++imageRequest;

    const image = new Image();

    if (remote) {

      image.crossOrigin = "anonymous";

    }

    function finish() {

      if (!remote) {

        URL.revokeObjectURL(source);

      }

    }

    status("Loading image...");

    image.onload = () => {

      finish();

      if (token !== imageRequest) return;

      /* Validate original image dimensions */

      if (
        !image.naturalWidth ||

        !image.naturalHeight ||

        image.naturalWidth >
          MAX_IMAGE_DIMENSION ||

        image.naturalHeight >
          MAX_IMAGE_DIMENSION ||

        image.naturalWidth *
          image.naturalHeight >
          MAX_IMAGE_PIXELS
      ) {

        status(
          "Image too large. Maximum 8192 pixels per side and 32 megapixels."
        );

        return;

      }

      try {

        /* Preserve original image resolution */

        canvas.width =
          image.naturalWidth;

        canvas.height =
          image.naturalHeight;

        context.drawImage(
          image,
          0,
          0
        );

        /* Confirm pixel access */

        context.getImageData(
          0,
          0,
          1,
          1
        );

        imageLoaded = true;

        canvas.hidden = false;

        $("placeholder").hidden = true;

        $("lens").hidden = true;

        $("fullscreen").disabled =
          !$("image-stage").requestFullscreen;

        $("remove-image").disabled = false;

        pixelX = 0;

        pixelY = 0;

        status(
          `Image loaded: ${canvas.width} × ${canvas.height}. Select a pixel.`
        );

      } catch (_) {

        removeImage();

        status(
          "Image pixels unavailable. Try a local image."
        );

      }

    };

    image.onerror = () => {

      finish();

      if (token === imageRequest) {

        status(
          "Cannot load image. Check the format or the remote host's CORS permissions."
        );

      }

    };

    image.src = source;

  }

  /* ==================================================
     LOAD LOCAL IMAGE
     ================================================== */

  function loadFile(file) {

    if (
      !SPOTIFY_PREMIUM ||
      !file
    ) {
      return;
    }

    if (
      file.type &&
      !file.type.startsWith("image/")
    ) {

      status("Choose an image file.");

      return;

    }

    loadImage(
      URL.createObjectURL(file)
    );

  }

  /* ==================================================
     INSPECT IMAGE PIXELS
     ================================================== */

  function sample(x, y, choose = false) {

    if (
      !SPOTIFY_PREMIUM ||
      !imageLoaded ||
      !context ||
      !zoom
    ) {
      return;
    }

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return;
    }

    pixelX = clamp(
      Math.floor(x),
      0,
      canvas.width - 1
    );

    pixelY = clamp(
      Math.floor(y),
      0,
      canvas.height - 1
    );

    let rgba;

    try {

      rgba = context.getImageData(
        pixelX,
        pixelY,
        1,
        1
      ).data;

    } catch (_) {

      status("Unable to read image pixel.");

      return;

    }

    const color =
      toHex([...rgba].slice(0, 3));

    /* ==================================================
       PIXEL MAGNIFIER
       9 × 9 PIXELS
       15× MAGNIFICATION
       ================================================== */

    zoom.clearRect(
      0,
      0,
      135,
      135
    );

    zoom.imageSmoothingEnabled = false;

    const sx =
      Math.max(0, pixelX - 4);

    const sy =
      Math.max(0, pixelY - 4);

    const ex =
      Math.min(
        canvas.width,
        pixelX + 5
      );

    const ey =
      Math.min(
        canvas.height,
        pixelY + 5
      );

    zoom.drawImage(
      canvas,

      sx,
      sy,

      ex - sx,
      ey - sy,

      (sx - pixelX + 4) * 15,
      (sy - pixelY + 4) * 15,

      (ex - sx) * 15,
      (ey - sy) * 15
    );

    /* Center pixel indicator */

    zoom.strokeStyle = "#ffffff";

    zoom.lineWidth = 2;

    zoom.strokeRect(
      60,
      60,
      15,
      15
    );

    zoom.strokeStyle = "#000000";

    zoom.lineWidth = 1;

    zoom.strokeRect(
      62,
      62,
      11,
      11
    );

    $("pixel").textContent =
      `${pixelX}, ${pixelY} · ${color}`;

    $("lens").hidden = false;

    /* Select pixel color */

    if (choose) {

      setHex(color);

      status(

        `Selected ${color} at (${pixelX}, ${pixelY})` +

        (
          rgba[3] < 255

            ? " · Alpha " +
              round(rgba[3] / 255 * 100) +
              "%"

            : ""
        ) +

        "."

      );

    }

  }

  /* ==================================================
     RESPONSIVE IMAGE COORDINATES

     Maintains accurate pixel sampling when
     the displayed image is resized.

     Works with:
       Desktop two-column layout
       Mobile stacked layout
       Fullscreen mode
     ================================================== */

  function imagePointer(event, choose = false) {

    if (!imageLoaded) return;

    const rect =
      canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    /* Account for object-fit: contain */

    const scale = Math.min(
      rect.width / canvas.width,
      rect.height / canvas.height
    );

    if (!scale) return;

    const displayedWidth =
      canvas.width * scale;

    const displayedHeight =
      canvas.height * scale;

    const offsetX =
      (rect.width - displayedWidth) / 2;

    const offsetY =
      (rect.height - displayedHeight) / 2;

    const localX =
      event.clientX - rect.left - offsetX;

    const localY =
      event.clientY - rect.top - offsetY;

    /* Ignore space outside the actual image */

    if (
      localX < 0 ||
      localY < 0 ||
      localX >= displayedWidth ||
      localY >= displayedHeight
    ) {
      return;
    }

    sample(
      localX / scale,

      localY / scale,

      choose
    );

  }

  /* ==================================================
     PREMIUM IMAGE EVENT CONTROLLERS
     ================================================== */

  if (SPOTIFY_PREMIUM) {

    /* Local image upload */

    $("file").onchange = event => {

      loadFile(
        event.target.files[0]
      );

      event.target.value = "";

    };

    /* Image URL */

    $("url-form").onsubmit = event => {

      event.preventDefault();

      try {

        const url = new URL(
          $("url").value.trim()
        );

        if (
          !["http:", "https:"]
            .includes(url.protocol)
        ) {
          throw new Error();
        }

        loadImage(
          url.href,
          true
        );

      } catch (_) {

        status(
          "Enter a valid HTTP or HTTPS image URL."
        );

      }

    };

    /* ==================================================
       DRAG AND DROP
       ================================================== */

    const stage = $("image-stage");

    stage.ondragover = event => {

      event.preventDefault();

      stage.classList.add("dragging");

    };

    stage.ondragleave = () => {

      stage.classList.remove("dragging");

    };

    stage.ondrop = event => {

      event.preventDefault();

      stage.classList.remove("dragging");

      loadFile(
        event.dataTransfer?.files?.[0]
      );

    };

    /* ==================================================
       PASTE IMAGE FROM CLIPBOARD
       ================================================== */

    document.addEventListener(
      "paste",

      event => {

        if (mode !== "image") return;

        const items = [
          ...(event.clipboardData?.items || [])
        ];

        const imageItem = items.find(
          item =>
            item.type.startsWith("image/")
        );

        if (imageItem) {

          event.preventDefault();

          loadFile(
            imageItem.getAsFile()
          );

        }

      }
    );

    /* ==================================================
       IMAGE POINTER CONTROLS
       ================================================== */

    canvas.onpointermove = event => {

      imagePointer(event);

    };

    canvas.onpointerdown = event => {

      if (event.button === 0) {

        imagePointer(
          event,
          true
        );

      }

    };

    /* ==================================================
       KEYBOARD PIXEL INSPECTION
       ================================================== */

    canvas.onkeydown = event => {

      const directions = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1]
      };

      if (directions[event.key]) {

        event.preventDefault();

        sample(
          pixelX + directions[event.key][0],

          pixelY + directions[event.key][1]
        );

      } else if (event.key === "Enter") {

        event.preventDefault();

        sample(
          pixelX,
          pixelY,
          true
        );

      }

    };

    /* ==================================================
       FULLSCREEN IMAGE INSPECTION
       ================================================== */

    $("fullscreen").onclick = async () => {

      if (!imageLoaded) return;

      try {

        if (
          document.fullscreenElement === stage
        ) {

          await document.exitFullscreen();

        } else if (stage.requestFullscreen) {

          await stage.requestFullscreen();

        } else {

          status("Full screen is unavailable.");

        }

      } catch (_) {

        status("Full screen is unavailable.");

      }

    };

    document.addEventListener(
      "fullscreenchange",

      () => {

        $("fullscreen").textContent =

          document.fullscreenElement === stage

            ? "Exit full screen"

            : "Full screen";

      }
    );

    /* Remove image */

    $("remove-image").onclick = () => {

      removeImage();

      status("Image removed.");

    };

  } else {

    /* Disable Premium image controls for Free */

    $("file").disabled = true;

    $("url").disabled = true;

    $("fullscreen").disabled = true;

    $("remove-image").disabled = true;

    $("image").hidden = true;

    $("url-form").querySelectorAll("button")
      .forEach(button => {
        button.disabled = true;
      });

  }

  /* ==================================================
     RESET ALL SETTINGS
     ================================================== */

  $("reset").onclick = () => {

    /* Invalidate pending screen selections */

    screenRequest++;

    if (screenPickerAbort) {

      screenPickerAbort.abort();

    }

    /* Remove current image */

    removeImage();

    /* Clear entire palette */

    palette = [];

    /* Restore default color */

    hex = DEFAULT_COLOR;

    hsv = rgbHSV(
      fromHex(DEFAULT_COLOR)
    );

    /* Restore Basic Color Chooser */

    selectMode("chooser");

    render();

    renderPalette();

    save();

    status(
      "Defaults restored and palette cleared."
    );

  };

  /* ==================================================
     INITIALIZE COLOR PICKER
     ================================================== */

  render();

  renderPalette();

  selectMode("chooser");

  /* ==================================================
     CONTROLLER READY
     ================================================== */

  console.info(
    "Music Session Hub — Color Picker initialized.",

    {

      plan: PLATINUM

        ? "Premium Platinum"

        : SPOTIFY_PREMIUM

          ? "Premium"

          : "Free",

      screenPicker:
        screenPickSupported,

      paletteLimit:
        PALETTE_LIMIT,

      cmyk:
        SPOTIFY_PREMIUM,

      imageInspection:
        SPOTIFY_PREMIUM,

      layout:
        "Responsive"

    }
  );

})();
