// Barcode reader for the U2BE stock pages. Everything runs on the phone:
// no picture and no number leaves the device from this file.
(function () {
  var base = new URL('./lib/', document.currentScript.src).href;
  ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (p, pre) { return /\.wasm$/.test(p) ? base + p : pre + p; } } });
  var OPT = { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E', 'Code128', 'Code39'], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 1 };
  var stream = null, live = 0;
  function norm(r) { return r.format === 'UPC-A' && r.text.length === 12 ? '0' + r.text : r.text; }
  async function decode(input) {
    var r = (await ZXingWASM.readBarcodes(input, OPT)).filter(function (x) { return x.isValid && x.text; })[0];
    return r ? { code: norm(r), format: r.format } : null;
  }
  function stop() { live++; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  // Calls onCode once, after the same number was read twice in a row.
  async function start(video, onCode) {
    stop();
    var me = live;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no-camera-api');
    var s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (me !== live) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
    stream = s; video.srcObject = s; video.setAttribute('playsinline', ''); video.muted = true;
    await video.play();
    var cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), prev = '', t0 = performance.now();
    (async function loop() {
      while (me === live) {
        if (video.videoWidth) {
          cv.width = video.videoWidth; cv.height = video.videoHeight;
          cx.drawImage(video, 0, 0);
          var hit = null;
          try { hit = await decode(cx.getImageData(0, 0, cv.width, cv.height)); } catch (e) { console.error(e); }
          if (me !== live) return;
          if (hit && hit.code === prev) { stop(); hit.ms = Math.round(performance.now() - t0); onCode(hit); return; }
          prev = hit ? hit.code : '';
        }
        await new Promise(function (r) { setTimeout(r, 120); });
      }
    })();
  }
  // EAN / UPC check digit, for numbers typed by hand.
  function checkDigitOk(c) {
    if (!/^\d+$/.test(c) || [8, 12, 13].indexOf(c.length) < 0) return false;
    var d = c.split('').map(Number), last = d.pop(), sum = 0;
    d.reverse().forEach(function (n, i) { sum += n * (i % 2 ? 1 : 3); });
    return (10 - sum % 10) % 10 === last;
  }
  window.U2BEScan = { start: start, stop: stop, decode: decode, checkDigitOk: checkDigitOk };
})();
