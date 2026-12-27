package com.shanhe.liezhen;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.FileNotFoundException;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The document and every executable resource live in the APK.
 * The WebView can only contact the selected game origin for the API. */
final class GameAssets {
    private static final Pattern API = Pattern.compile("/api/(session|health|register|login|logout|create|join|releaseSeat|act|poll|resolve|events)");
    private static final Pattern PATH = Pattern.compile("/[A-Za-z0-9_-]+(?:/[A-Za-z0-9_.-]+)?\\.[A-Za-z0-9]+");
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d+)-(\\d*)");
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self'; media-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
    private final AssetManager resources;
    private final Uri origin;

    GameAssets(AssetManager resources, Uri origin) {
        this.resources = resources;
        this.origin = origin;
    }

    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "png": return "image/png";
            case "svg": return "image/svg+xml";
            case "webp": return "image/webp";
            case "mp3": return "audio/mpeg";
            case "webmanifest": return "application/manifest+json";
            default: return null;
        }
    }

    private WebResourceResponse fail(int code) {
        return new WebResourceResponse("text/plain", "UTF-8", code,
            code == 416 ? "Range Not Satisfiable" : "Not Found", null,
            new ByteArrayInputStream(new byte[0]));
    }

    WebResourceResponse open(WebResourceRequest req) {
        Uri url = req.getUrl();
        if (!origin.getScheme().equals(url.getScheme()) || !origin.getAuthority().equals(url.getAuthority())) return fail(404);
        String path = url.getPath();
        if (path == null || path.contains("..") || path.contains("\\")) return fail(404);
        if (!req.isForMainFrame() && API.matcher(path).matches() &&
            ("GET".equals(req.getMethod()) || "POST".equals(req.getMethod()))) return null;

        if (!"GET".equals(req.getMethod())) return fail(404);
        if (path.equals("/")) path = "/index.html";
        if (!PATH.matcher(path).matches() || (req.isForMainFrame() && !path.equals("/index.html"))) return fail(404);
        String type = mime(path);
        if (type == null) return fail(404);
        Map<String,String> headers = new HashMap<>();
        headers.put("Content-Security-Policy", CSP);
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Cache-Control", "no-store");
        headers.put("Referrer-Policy", "no-referrer");
        String file = "www" + path;
        try {
            if (type.equals("audio/mpeg")) return music(req, file, headers);
            InputStream data = resources.open(file, AssetManager.ACCESS_STREAMING);
            return new WebResourceResponse(type, type.startsWith("text/") ? "UTF-8" : null,
                200, "OK", headers, data);
        } catch (IOException ex) {
            return fail(404);
        }
    }

    private WebResourceResponse music(WebResourceRequest req, String file, Map<String,String> headers) throws IOException {
        long length;
        try (AssetFileDescriptor fd = resources.openFd(file)) { length = fd.getLength(); }
        long start = 0, end = length - 1;
        String range = null;
        for (Map.Entry<String, String> item : req.getRequestHeaders().entrySet()) {
            if (item.getKey().equalsIgnoreCase("Range")) range = item.getValue();
        }
        headers.put("Accept-Ranges", "bytes");
        if (range != null) {
            Matcher m = RANGE.matcher(range);
            if (!m.matches()) return fail(416);
            try {
                start = Long.parseLong(m.group(1));
                if (!m.group(2).isEmpty()) end = Math.min(end, Long.parseLong(m.group(2)));
            } catch (NumberFormatException badRange) { return fail(416); }
            if (start > end) return fail(416);
            headers.put("Content-Range", "bytes " + start + "-" + end + "/" + length);
        }
        InputStream data = resources.open(file, AssetManager.ACCESS_RANDOM);
        try {
            for (long remain = start; remain > 0;) {
                long skipped = data.skip(remain);
                if (skipped <= 0) throw new FileNotFoundException(file);
                remain -= skipped;
            }
        } catch (IOException ex) {
            data.close();
            throw ex;
        }
        final long count = end - start + 1;
        headers.put("Content-Length", String.valueOf(count));
        return new WebResourceResponse("audio/mpeg", null,
            range == null ? 200 : 206, range == null ? "OK" : "Partial Content", headers,
            new FilterInputStream(data) {
                long bytesLeft = count;

                @Override public int read() throws IOException {
                    if (bytesLeft <= 0) return -1;
                    int value = super.read();
                    if (value >= 0) bytesLeft--;
                    return value;
                }

                @Override public int read(byte[] dst, int off, int len) throws IOException {
                    if (bytesLeft <= 0) return -1;
                    int got = super.read(dst, off, (int) Math.min(bytesLeft, len));
                    if (got > 0) bytesLeft -= got;
                    return got;
                }
            });
    }
}
