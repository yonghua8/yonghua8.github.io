// ==========================================
// 电子墨水屏统一操作 - 支持2.13/2.9/4.2寸
// ==========================================

// ---- 屏幕配置 ----
var SCREENS = {
  '2.13': {
    label: '2.13寸',
    driver: 'SSD1680',
    driverValue: '02',
    initData: '09',
    canvasW: 250, canvasH: 128,
    rotate: 'ROTATE_3',
    draw: {
      titleBarW: 250, titleBarH: 48,
      nameSmallLen: 9, nameSizeSmall: '27px', nameSizeBig: '30px',
      nameX: 3, nameY: 34,
      cxMode: 'center', cxValue: 125,
      xnByLen: [42, 71, 85, 102, 102],
      intPriceSize: '75px', intPriceY: 110,
      dotPriceSize: '40px', dotPriceY: 85,
      yenSize: '50px', yenY: 90,
      unitSize: '26px', unitY: 110, unitXOffset: 4,
      useFontControls: true
    }
  },
  '2.9': {
    label: '2.9寸',
    driver: 'SSD1619',
    driverValue: '02',
    initData: '07',
    canvasW: 296, canvasH: 128,
    rotate: 'ROTATE_2_9',
    draw: {
      titleBarW: 296, titleBarH: 50,
      nameSmallLen: 9, nameSizeSmall: '26px', nameSizeBig: '30px',
      nameX: 6, nameY: 34,
      cxMode: 'fixed', cxValue: 148,
      xnByLen: [38, 65, 78, 95, 95],
      intPriceSize: '72px', intPriceY: 115,
      dotPriceSize: '38px', dotPriceY: 92,
      yenSize: '48px', yenY: 98,
      unitSize: '26px', unitY: 115, unitXOffset: 4,
      useFontControls: false
    }
  },
  '4.2': {
    label: '4.2寸',
    driver: 'SSD1619',
    driverValue: '02',
    initData: '02',
    canvasW: 400, canvasH: 300,
    rotate: null,
    draw: {
      titleBarW: 400, titleBarH: 65,
      nameSmallLen: 9, nameSizeSmall: '38px', nameSizeBig: '42px',
      nameX: 8, nameY: 46,
      cxMode: 'center', cxValue: 200,
      xnByLen: [55, 95, 115, 140, 140],
      intPriceSize: '100px', intPriceY: 155,
      dotPriceSize: '55px', dotPriceY: 120,
      yenSize: '65px', yenY: 125,
      unitSize: '36px', unitY: 155, unitXOffset: 5,
      useFontControls: false
    }
  }
};

// ---- 全局状态 ----
var currentScreen = null;
var bleDevice, gattServer;
var epdService, epdCharacteristic;
var reconnectTrys = 0;
var canvas, ctx;
var startTime;

var EpdCmd = {
  SET_PINS:        0x00,
  INIT:            0x01,
  CLEAR:           0x02,
  SEND_CMD:        0x03,
  SEND_DATA:       0x04,
  REFRESH:         0x05,
  SLEEP:           0x06,
  SAVE_PRODUCT:    0x07,
  VERIFY_PASSWORD: 0x08,
  SET_TIME:        0x20,
  SET_CONFIG:      0x90,
  SYS_RESET:       0x91,
  SYS_SLEEP:       0x92,
  CFG_ERASE:       0x99
};

// ==========================================
// 屏幕切换
// ==========================================
function onScreenChange() {
  var key = document.getElementById('screenSelect').value;
  currentScreen = SCREENS[key] || null;

  if (!currentScreen) {
    document.getElementById('pageTitle').textContent = '电子墨水屏蓝牙操作';
    document.getElementById('screenInfo').textContent = '';
    document.getElementById('fontControls').style.display = 'none';
    return;
  }

  // 标题
  document.getElementById('pageTitle').textContent = currentScreen.label + '电子墨水屏蓝牙操作';

  // 设置驱动值
  document.getElementById('epddriver').value = currentScreen.driverValue;

  // 画布尺寸
  canvas = document.getElementById('canvas');
  canvas.width = currentScreen.canvasW;
  canvas.height = currentScreen.canvasH;
  ctx = canvas.getContext('2d');

  // 字体控件(仅2.13可见)
  document.getElementById('fontControls').style.display =
    currentScreen.draw.useFontControls ? '' : 'none';

  // 信息栏
  document.getElementById('screenInfo').textContent =
    '分辨率: ' + currentScreen.canvasW + 'x' + currentScreen.canvasH +
    ' | 驱动: ' + currentScreen.driver +
    ' | 初始化: 01' + currentScreen.initData +
    (currentScreen.rotate ? ' | 旋转发送' : ' | 直接发送');

  filterDitheringOptions();
}

// ==========================================
// 旋转函数
// ==========================================
function ROTATE_3(canvasIn) {
  var c = document.createElement('canvas');
  c.width = 128; c.height = 250;
  var ctx2 = c.getContext('2d');
  ctx2.translate(0, 250);
  ctx2.rotate(-Math.PI / 2);
  ctx2.drawImage(canvasIn, 0, 0);
  return c;
}

function ROTATE_2_9(canvasIn) {
  var c = document.createElement('canvas');
  c.width = 128; c.height = 296;
  var ctx2 = c.getContext('2d');
  ctx2.translate(0, 296);
  ctx2.rotate(-Math.PI / 2);
  ctx2.drawImage(canvasIn, 0, 0);
  return c;
}

// ==========================================
// 价签绘制 (统一，参数来自 currentScreen.draw)
// ==========================================
async function drawTag() {
  if (!currentScreen) {
    alert('请先选择屏幕类型！');
    return;
  }
  var cfg = currentScreen.draw;
  var c = document.getElementById('canvas');
  var cctx = c.getContext('2d');

  // 清空
  cctx.fillStyle = 'white';
  cctx.fillRect(0, 0, c.width, c.height);

  // 红色标题栏
  cctx.fillStyle = 'red';
  cctx.fillRect(0, 0, cfg.titleBarW, cfg.titleBarH);

  // 商品名称
  cctx.textAlign = 'left';
  cctx.fillStyle = 'white';
  var productName = document.getElementById('productName').value;
  var nameSize = productName.length < cfg.nameSmallLen ? cfg.nameSizeBig : cfg.nameSizeSmall;
  cctx.font = nameSize + " 'KaiTi', sans-serif";
  cctx.fillText(productName, cfg.nameX, cfg.nameY);

  // 商品金额
  cctx.textAlign = 'center';

  // 2.13寸使用DOM字体控件
  if (cfg.useFontControls) {
    var fontFamily = document.getElementById('font-family').value;
    var fontSize = document.getElementById('font-size').value;
    var fontWeight = document.getElementById('font-weight').value;
    var fontStyle = fontWeight === '' ? '' : 'bold ';
    fontStyle += fontSize + 'px ';
    fontStyle += fontFamily;
    cctx.font = fontStyle;
  }

  cctx.fillStyle = 'red';
  var cx = cfg.cxMode === 'center' ? c.width / 2 : cfg.cxValue;
  var productPrice = document.getElementById('productPrice').value;

  var intPrice, dotPrice;
  if (productPrice.indexOf('.') !== -1) {
    var parts = productPrice.split('.');
    intPrice = parts[0];
    dotPrice = '.' + parts[1];
  } else {
    intPrice = productPrice;
    dotPrice = '';
  }

  var lenIdx = Math.min(intPrice.length, cfg.xnByLen.length) - 1;
  if (lenIdx < 0) lenIdx = cfg.xnByLen.length - 1;
  var xn = cfg.xnByLen[lenIdx];

  // 小数
  if (dotPrice !== '') {
    cctx.font = 'bold ' + cfg.dotPriceSize + " 'Arial'";
    cctx.fillText(dotPrice, cx + xn, cfg.dotPriceY);
  }

  // 整数
  cctx.font = 'bold ' + cfg.intPriceSize + " 'Arial'";
  cctx.fillText(intPrice, cx, cfg.intPriceY);

  // 单位
  var productPriceUnit = document.getElementById('productPriceUnit').value;
  var productPriceUnitSVal = document.getElementById('productPriceUnitS').value;
  if (productPriceUnitSVal !== '') {
    cctx.font = 'bold ' + cfg.unitSize + " 'Arial', sans-serif";
    cctx.fillStyle = 'black';
    productPriceUnit = ' 元/' + productPriceUnit;
    cctx.fillText(productPriceUnit, cx + xn + cfg.unitXOffset, cfg.unitY);
  }

  // ¥ 符号
  cctx.fillStyle = 'black';
  cctx.font = 'bold ' + cfg.yenSize + " 'Arial'";
  var priceTagX = cx - xn;
  cctx.fillText('¥', priceTagX, cfg.yenY);

  // 画完发送图片
  await sendimg();

  // 发送密码（如有）
  var pwd = document.getElementById('pwdInput').value.trim();
  if (pwd.length === 6) {
    addLog('🔐 自动发送密码：' + pwd);
    await verifyPassword();
  }

  // 保存产品信息到设备
  await saveProductInfo();
}

// ==========================================
// 发送图片 (统一，根据屏幕类型旋转)
// ==========================================
async function sendimg() {
  var status = document.getElementById('status');
  var driver = document.getElementById('epddriver').value;
  var mode = document.getElementById('dithering').value;

  if (!currentScreen) {
    alert('请先选择屏幕类型！');
    return;
  }

  if (mode === '') {
    alert('请选择一种取模算法！');
    return;
  }

  startTime = new Date().getTime();
  status.parentElement.style.display = 'block';

  // 发送屏幕初始化指令
  addLog('发送屏幕初始化指令: 01' + currentScreen.initData);
  if (!(await write(EpdCmd.INIT, currentScreen.initData))) {
    addLog('初始化指令发送失败！');
    return;
  }

  var srcCanvas = document.getElementById('canvas');

  // 旋转
  var out = srcCanvas;
  if (currentScreen.rotate === 'ROTATE_3') {
    out = ROTATE_3(srcCanvas);
  } else if (currentScreen.rotate === 'ROTATE_2_9') {
    out = ROTATE_2_9(srcCanvas);
  }

  if (mode.indexOf('bwr') === 0) {
    var invert = (driver === '02') || (driver === '05');
    await epdWrite(driver === '02' ? 0x24 : 0x10, canvas2bytes(out, 'bw'));
    await epdWrite(driver === '02' ? 0x26 : 0x13, canvas2bytes(out, 'red', invert));
  } else {
    await epdWrite(driver === '04' ? 0x24 : 0x13, canvas2bytes(out, 'bw'));
  }

  await write(EpdCmd.REFRESH);

  var sendTime = (new Date().getTime() - startTime) / 1000.0;
  addLog('发送完成！耗时: ' + sendTime + 's');
  setStatus('发送完成！耗时: ' + sendTime + 's');

  setTimeout(function() {
    status.parentElement.style.display = 'none';
  }, 5000);
}

// ==========================================
// BLE 蓝牙
// ==========================================
function resetVariables() {
  gattServer = null;
  epdService = null;
  epdCharacteristic = null;
  var logEl = document.getElementById('log');
  if (logEl) logEl.value = '';
}

async function handleError(error) {
  console.error(error);
  resetVariables();
  if (bleDevice == null) return;
  if (reconnectTrys <= 5) {
    reconnectTrys++;
    await connect();
  } else {
    addLog('连接失败！');
    reconnectTrys = 0;
  }
}

async function write(cmd, data, withResponse) {
  if (withResponse === undefined) withResponse = true;
  if (!epdCharacteristic) {
    addLog('服务不可用，请检查蓝牙连接');
    return false;
  }
  var payload = [cmd];
  if (data) {
    if (typeof data === 'string') data = hex2bytes(data);
    if (data instanceof Uint8Array) data = Array.from(data);
    payload.push.apply(payload, data);
  }
  addLog('<span class="action">⇑</span> ' + bytes2hex(payload));
  try {
    if (withResponse)
      await epdCharacteristic.writeValueWithResponse(Uint8Array.from(payload));
    else
      await epdCharacteristic.writeValueWithoutResponse(Uint8Array.from(payload));
  } catch (e) {
    console.error(e);
    if (e.message) addLog(e.message);
    return false;
  }
  return true;
}

async function epdWrite(cmd, data) {
  var chunkSize = document.getElementById('mtusize').value - 1;
  var interleavedCount = document.getElementById('interleavedcount').value;
  var count = Math.round(data.length / chunkSize);
  var chunkIdx = 0;
  var noReplyCount = interleavedCount;

  if (typeof data === 'string') data = hex2bytes(data);

  await write(EpdCmd.SEND_CMD, [cmd]);
  for (var i = 0; i < data.length; i += chunkSize) {
    var currentTime = (new Date().getTime() - startTime) / 1000.0;
    setStatus('命令：0x' + cmd.toString(16) + ', 数据块: ' + (chunkIdx + 1) + '/' + (count + 1) + ', 总用时: ' + currentTime + 's');
    if (noReplyCount > 0) {
      await write(EpdCmd.SEND_DATA, data.slice(i, i + chunkSize), false);
      noReplyCount--;
    } else {
      await write(EpdCmd.SEND_DATA, data.slice(i, i + chunkSize), true);
      noReplyCount = interleavedCount;
    }
    chunkIdx++;
  }
}

async function setDriver() {
  await write(EpdCmd.SET_PINS, document.getElementById('epdpins').value);
  await write(EpdCmd.INIT, currentScreen.initData);
}

async function syncTime(mode) {
  var timestamp = new Date().getTime() / 1000;
  var data = new Uint8Array([
    (timestamp >> 24) & 0xFF,
    (timestamp >> 16) & 0xFF,
    (timestamp >> 8) & 0xFF,
    timestamp & 0xFF,
    -(new Date().getTimezoneOffset() / 60),
    mode
  ]);
  if (await write(EpdCmd.SET_TIME, data)) {
    addLog('时间已同步！');
  }
}

async function clearScreen() {
  if (confirm('确认清除屏幕内容?')) {
    await write(EpdCmd.CLEAR);
  }
}

async function sendcmd() {
  var cmdTXT = document.getElementById('cmdTXT');
  if (!cmdTXT) return;
  if (cmdTXT.value === '') return;
  var bytes = hex2bytes(cmdTXT.value);
  await write(bytes[0], bytes.length > 1 ? bytes.slice(1) : null);
}

function updateButtonStatus() {
  var connected = gattServer != null && gattServer.connected;
  var status = connected ? null : 'disabled';
  var rb = document.getElementById('reconnectbutton');
  if (rb) rb.disabled = (gattServer == null || gattServer.connected) ? 'disabled' : null;
  document.getElementById('calendarmodebutton').disabled = status;
  document.getElementById('clockmodebutton').disabled = status;
  document.getElementById('clearscreenbutton').disabled = status;
  document.getElementById('sendimgbutton').disabled = status;
  document.getElementById('setDriverbutton').disabled = status;
  var vpb = document.getElementById('verifyPasswordButton');
  if (vpb) vpb.disabled = status;
}

function disconnect() {
  document.getElementById('connectbutton').innerHTML = '连接';
  updateButtonStatus();
  resetVariables();
  addLog('已断开连接.');
}

async function preConnect() {
  if (!currentScreen) {
    alert('请先选择屏幕类型！');
    return;
  }
  if (gattServer != null && gattServer.connected) {
    if (bleDevice != null && bleDevice.gatt.connected) {
      bleDevice.gatt.disconnect();
    }
  } else {
    reconnectTrys = 0;
    try {
      var svcUuid = '62750001-d828-918d-fb46-b6c11c675aec';
      bleDevice = await navigator.bluetooth.requestDevice({
        filters: [{ services: [svcUuid] }]
      });
    } catch (e) {
      console.error(e);
      if (e.message) addLog(e.message);
      addLog('请检查蓝牙是否已开启，且使用的浏览器支持蓝牙！建议使用以下浏览器：');
      addLog('• 电脑: Chrome/Edge');
      addLog('• Android: Chrome/Edge');
      addLog('• iOS: Bluefy 浏览器');
      return;
    }

    bleDevice.addEventListener('gattserverdisconnected', disconnect);
    try {
      await connect();
    } catch (e) {
      await handleError(e);
    }
  }
}

async function reConnect() {
  reconnectTrys = 0;
  if (bleDevice != null && bleDevice.gatt.connected)
    bleDevice.gatt.disconnect();
  resetVariables();
  addLog('正在重连');
  setTimeout(async function() { await connect(); }, 300);
}

async function connect() {
  if (epdCharacteristic == null && bleDevice != null) {
    addLog('正在连接: ' + bleDevice.name);

    gattServer = await bleDevice.gatt.connect();
    addLog('  找到 GATT Server');

    epdService = await gattServer.getPrimaryService('62750001-d828-918d-fb46-b6c11c675aec');
    addLog('  找到 EPD Service');

    epdCharacteristic = await epdService.getCharacteristic('62750002-d828-918d-fb46-b6c11c675aec');
    addLog('  找到 Characteristic');

    await epdCharacteristic.startNotifications();

    epdCharacteristic.addEventListener('characteristicvaluechanged', function(event) {
      var eventValue = bytes2hex(event.target.value.buffer);
      addLog('<span class="action">⇓ 收到数据：</span> ' + eventValue);

      var rawData = new TextDecoder().decode(event.target.value.buffer);

      if (rawData.indexOf('epd_content|') === 0) {
        var parts = rawData.split('|');
        if (parts.length >= 5) {
          document.getElementById('productTemplateId').value = parts[1];
          document.getElementById('productName').value = parts[2];
          document.getElementById('productPrice').value = parts[3];
          document.getElementById('productPriceUnit').value = parts[4];
          document.getElementById('productPriceUnitS').value = parts[4];
          addLog('✅ 解析产品信息：模板ID=' + parts[1] + ', 名称=' + parts[2] + ', 价格=' + parts[3] + ', 单位=' + parts[4]);
        }
      }

      filterDitheringOptions();
    });

    await write(EpdCmd.INIT, currentScreen.initData);

    document.getElementById('connectbutton').innerHTML = '断开';
    updateButtonStatus();
  }
}

// ==========================================
// 工具函数
// ==========================================
function setStatus(statusText) {
  document.getElementById('status').innerHTML = statusText;
}

function addLog(logTXT) {
  var log = document.getElementById('log');
  var now = new Date();
  var time = String(now.getHours()).padStart(2, '0') + ':' +
         String(now.getMinutes()).padStart(2, '0') + ':' +
         String(now.getSeconds()).padStart(2, '0') + ' ';
  log.innerHTML += '<span class="time">' + time + '</span>' + logTXT + '<br>';
  log.scrollTop = log.scrollHeight;
  while ((log.innerHTML.match(/<br>/g) || []).length > 20) {
    var logs_br_position = log.innerHTML.search('<br>');
    log.innerHTML = log.innerHTML.substring(logs_br_position + 4);
    log.scrollTop = log.scrollHeight;
  }
}

function clearLog() {
  document.getElementById('log').innerHTML = '';
}

function hex2bytes(hex) {
  for (var bytes = [], c = 0; c < hex.length; c += 2)
    bytes.push(parseInt(hex.substr(c, 2), 16));
  return new Uint8Array(bytes);
}

function bytes2hex(data) {
  return new Uint8Array(data).reduce(
    function(memo, i) {
      return memo + ('0' + i.toString(16)).slice(-2);
    }, '');
}

function intToHex(intIn) {
  var stringOut = ('0000' + intIn.toString(16)).substr(-4);
  return stringOut.substring(2, 4) + stringOut.substring(0, 2);
}

// ==========================================
// 图片 & 取模
// ==========================================
async function update_image() {
  var image = new Image();
  var image_file = document.getElementById('image_file');
  if (image_file.files.length > 0) {
    var file = image_file.files[0];
    image.src = URL.createObjectURL(file);
  } else {
    image.src = document.getElementById('demo-img').src;
  }

  image.onload = function(event) {
    URL.revokeObjectURL(this.src);
    ctx.drawImage(image, 0, 0, image.width, image.height, 0, 0, canvas.width, canvas.height);
    convert_dithering();
  };
}

function clear_canvas() {
  if (confirm('确认清除画布内容?')) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function convert_dithering() {
  var mode = document.getElementById('dithering').value;
  if (mode === '') return;

  if (mode.indexOf('bwr') === 0) {
    ditheringCanvasByPalette(canvas, bwrPalette, mode);
  } else {
    dithering(ctx, canvas.width, canvas.height, parseInt(document.getElementById('threshold').value), mode);
  }
}

function filterDitheringOptions() {
  var driver = document.getElementById('epddriver').value;
  var dithering = document.getElementById('dithering');
  var optgroups = dithering.getElementsByTagName('optgroup');
  for (var i = 0; i < optgroups.length; i++) {
    var drivers = optgroups[i].getAttribute('data-driver').split('|');
    // 驱动匹配 — 保留原始逻辑
  }
}

// ==========================================
// Debug
// ==========================================
function checkDebugMode() {
  var link = document.getElementById('debug-toggle');
  if (!link) return;
  var urlParams = new URLSearchParams(window.location.search);
  var debugMode = urlParams.get('debug');

  if (debugMode === 'true') {
    document.body.classList.add('debug-mode');
    link.innerHTML = '正常模式';
    link.setAttribute('href', window.location.pathname);
    addLog('注意：开发模式功能已开启！不懂请不要随意修改，否则后果自负！');
  } else {
    document.body.classList.remove('debug-mode');
    link.innerHTML = '开发模式';
    link.setAttribute('href', window.location.pathname + '?debug=true');
  }
}

function checkPrice(input) {
  var value = input.value.replace(/[^\d.]/g, '');

  var dotIndex = value.indexOf('.');
  if (dotIndex !== -1) {
    value = value.slice(0, dotIndex + 1) + value.slice(dotIndex + 1).replace(/\./g, '');

    if (value.length > dotIndex + 3) {
      value = value.slice(0, dotIndex + 3);
    }
  }

  if (parseFloat(value) > 9999.99) {
    value = '9999.99';
  }

  input.value = value;
}

function productPriceUnitSelect() {
  var productPriceUnitValue = document.getElementById('productPriceUnitS').value;
  document.getElementById('productPriceUnit').value = productPriceUnitValue;
}

async function verifyPassword() {
  try {
    var pwd = document.getElementById('pwdInput').value.trim();

    if (!epdCharacteristic) {
      addLog('❌ 请先连接蓝牙');
      return;
    }
    if (pwd.length !== 6) {
      addLog('❌ 密码必须6位');
      return;
    }

    addLog('🔐 正在验证密码：' + pwd);

    var encoder = new TextEncoder();
    var payload = encoder.encode(pwd);

    var sendData = new Uint8Array(1 + payload.length);
    sendData[0] = EpdCmd.VERIFY_PASSWORD;
    sendData.set(payload, 1);

    await epdCharacteristic.writeValue(sendData);
  } catch (e) {
    addLog('发送失败：' + e);
    console.error(e);
  }
}

function hexToString(hex) {
  var str = '';
  for (var i = 0; i < hex.length; i += 2) {
    var byte = parseInt(hex.substr(i, 2), 16);
    str += String.fromCharCode(byte);
  }
  try {
    return decodeURIComponent(escape(str));
  } catch (e) {
    return str;
  }
}

async function saveProductInfo() {
  try {
    addLog('发送产品信息');

    var templateId = document.getElementById('productTemplateId').value.trim();
    var name       = document.getElementById('productName').value.trim();
    var price      = document.getElementById('productPrice').value.trim();
    var unit       = document.getElementById('productPriceUnit').value.trim();

    if (!templateId || !name || !price || !unit) {
      alert('请填写完整产品信息！');
      return;
    }

    var dataStr = 'epd_content|' + templateId + '|' + name + '|' + price + '|' + unit;
    var encoder = new TextEncoder();
    var payload = encoder.encode(dataStr);

    var sendData = new Uint8Array(1 + payload.length);
    sendData[0] = EpdCmd.SAVE_PRODUCT;
    sendData.set(payload, 1);

    await epdCharacteristic.writeValue(sendData);

    addLog('✅ 产品信息已发送：' + dataStr);
  } catch (e) {
    addLog('❌ 发送失败：' + e);
    console.error(e);
  }
}

// ==========================================
// 初始化
// ==========================================
document.body.onload = function() {
  canvas = document.getElementById('canvas');
  ctx = canvas.getContext('2d');

  updateButtonStatus();
  update_image();
  filterDitheringOptions();
  checkDebugMode();
};
