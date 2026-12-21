(function () {
    "use strict";

    var screenEl = document.getElementById("screen");
    if (!screenEl) {
        return;
    }

    var reducedMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var WIDTH = 80;
    var HEIGHT = 40;
    var RENDER_SCALE = 3;
    var RWIDTH = WIDTH * RENDER_SCALE;
    var RHEIGHT = HEIGHT * RENDER_SCALE;

    function Vertex(x, y, z, w) {
        this.x = x;
        this.y = y;
        this.z = z;
        this.w = w;
    }

    function Edge(a, b) {
        this.start = a;
        this.end = b;
    }

    var vertices = [];
    var edges = [];

    function initTesseract() {
        var x, y, z, w, i, j, diff;
        for (x = -1; x <= 1; x += 2) {
            for (y = -1; y <= 1; y += 2) {
                for (z = -1; z <= 1; z += 2) {
                    for (w = -1; w <= 1; w += 2) {
                        vertices.push(new Vertex(x, y, z, w));
                    }
                }
            }
        }
        for (i = 0; i < 16; i++) {
            for (j = i + 1; j < 16; j++) {
                diff = 0;
                if (vertices[i].x !== vertices[j].x) { diff++; }
                if (vertices[i].y !== vertices[j].y) { diff++; }
                if (vertices[i].z !== vertices[j].z) { diff++; }
                if (vertices[i].w !== vertices[j].w) { diff++; }
                if (diff === 1) {
                    edges.push(new Edge(i, j));
                }
            }
        }
    }

    var zbuffer = [];
    var buffer = [];

    function initBuffers() {
        var x, y;
        for (y = 0; y < RHEIGHT; y++) {
            zbuffer[y] = [];
            for (x = 0; x < RWIDTH; x++) {
                zbuffer[y][x] = -1e9;
            }
        }
        for (y = 0; y < HEIGHT; y++) {
            buffer[y] = [];
            for (x = 0; x < WIDTH; x++) {
                buffer[y][x] = " ";
            }
        }
    }

    function plot(x, y, depth) {
        if (x >= 0 && x < RWIDTH && y >= 0 && y < RHEIGHT) {
            if (depth > zbuffer[y][x]) {
                zbuffer[y][x] = depth;
            }
        }
    }

    function drawLine(x0, y0, d0, x1, y1, d1) {
        var dx = Math.abs(x1 - x0);
        var sx = x0 < x1 ? 1 : -1;
        var dy = -Math.abs(y1 - y0);
        var sy = y0 < y1 ? 1 : -1;
        var err = dx + dy;
        var steps = Math.max(dx, -dy);
        var step = 0;
        var t, depth, e2;

        while (true) {
            t = steps ? step / steps : 0;
            depth = d0 + (d1 - d0) * t;
            plot(x0, y0, depth);
            if (x0 === x1 && y0 === y1) {
                break;
            }
            e2 = 2 * err;
            if (e2 >= dy) {
                err += dy;
                x0 += sx;
            }
            if (e2 <= dx) {
                err += dx;
                y0 += sy;
            }
            step++;
        }
    }

    var angle_x = 0.4;
    var angle_y = 0.7;
    var angle_xw = 0.35;
    var angle_yw = 0.2;
    var angle_zw = 0.15;
    var running = true;
    var rafId = 0;

    function frame() {
        initBuffers();

        var i, x, y, z, w, cos_xw, sin_xw, cos_yw, sin_yw, cos_zw, sin_zw;
        var tempY, tempZ, tempX, wFactor, distance, factor, px, py, depth;
        var projected = [];
        var e, a, b, sy, sx, rx, ry, maxDepth, idx, output, ramp;

        for (i = 0; i < vertices.length; i++) {
            x = vertices[i].x;
            y = vertices[i].y;
            z = vertices[i].z;
            w = vertices[i].w;

            cos_xw = Math.cos(angle_xw);
            sin_xw = Math.sin(angle_xw);
            tempX = x * cos_xw - w * sin_xw;
            w = x * sin_xw + w * cos_xw;
            x = tempX;

            cos_yw = Math.cos(angle_yw);
            sin_yw = Math.sin(angle_yw);
            tempY = y * cos_yw - w * sin_yw;
            w = y * sin_yw + w * cos_yw;
            y = tempY;

            cos_zw = Math.cos(angle_zw);
            sin_zw = Math.sin(angle_zw);
            tempZ = z * cos_zw - w * sin_zw;
            w = z * sin_zw + w * cos_zw;
            z = tempZ;

            tempY = y * Math.cos(angle_x) - z * Math.sin(angle_x);
            tempZ = y * Math.sin(angle_x) + z * Math.cos(angle_x);
            y = tempY;
            z = tempZ;

            tempX = x * Math.cos(angle_y) + z * Math.sin(angle_y);
            z = -x * Math.sin(angle_y) + z * Math.cos(angle_y);
            x = tempX;

            wFactor = 1 / (2 - w * 0.5);
            x *= wFactor;
            y *= wFactor;
            z *= wFactor;

            distance = 4;
            factor = 50 / (distance - z * 0.5);
            px = Math.floor(x * factor * 2 * RENDER_SCALE + RWIDTH / 2);
            py = Math.floor(y * factor * RENDER_SCALE + RHEIGHT / 2);
            depth = 1 / (1 + Math.abs(z) * 0.5);

            projected.push({ x: px, y: py, depth: depth });
        }

        for (i = 0; i < edges.length; i++) {
            e = edges[i];
            a = projected[e.start];
            b = projected[e.end];
            drawLine(a.x, a.y, a.depth, b.x, b.y, b.depth);
        }

        ramp = " .:-=+*#%@";
        for (y = 0; y < HEIGHT; y++) {
            for (x = 0; x < WIDTH; x++) {
                maxDepth = -1e9;
                for (sy = 0; sy < RENDER_SCALE; sy++) {
                    for (sx = 0; sx < RENDER_SCALE; sx++) {
                        rx = x * RENDER_SCALE + sx;
                        ry = y * RENDER_SCALE + sy;
                        if (zbuffer[ry][rx] > maxDepth) {
                            maxDepth = zbuffer[ry][rx];
                        }
                    }
                }
                if (maxDepth > -1e8) {
                    idx = Math.min(9, Math.floor(maxDepth * 9));
                    buffer[y][x] = ramp[idx];
                } else {
                    buffer[y][x] = " ";
                }
            }
        }

        output = "";
        for (y = 0; y < HEIGHT; y++) {
            output += buffer[y].join("") + "\n";
        }
        screenEl.textContent = output;

        if (!reducedMotion && running) {
            angle_x += 0.01;
            angle_y += 0.015;
            angle_xw += 0.007;
            angle_yw += 0.005;
            angle_zw += 0.009;
            rafId = window.requestAnimationFrame(frame);
        }
    }

    initTesseract();
    frame();

    if (window.matchMedia) {
        var motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        var onChange = function (event) {
            reducedMotion = event.matches;
            if (reducedMotion) {
                running = false;
            } else if (!running) {
                running = true;
                rafId = window.requestAnimationFrame(frame);
            }
        };
        if (motionQuery.addEventListener) {
            motionQuery.addEventListener("change", onChange);
        } else if (motionQuery.addListener) {
            motionQuery.addListener(onChange);
        }
    }
})();
