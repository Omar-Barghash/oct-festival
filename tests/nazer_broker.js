// Two local MQTT-over-WebSocket brokers for tests/ui_nazer.test.py (npm i aedes@0.51 ws somewhere on NODE_PATH).
const aedes = require('aedes'), http = require('http'), { WebSocketServer, createWebSocketStream } = require('ws');
[9001, 9002].forEach(p => { const b = aedes(), s = http.createServer(); new WebSocketServer({ server: s, handleProtocols: () => 'mqtt' }).on('connection', w => b.handle(createWebSocketStream(w))); s.listen(p, '127.0.0.1'); });
