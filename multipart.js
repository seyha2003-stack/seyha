const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB

/**
 * Parse multipart/form-data request strictly on Buffer boundaries
 * so binary image/video files and UTF-8 Khmer text fields stay intact.
 */
function parseMultipart(req, maxBytes = MAX_UPLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      return reject(new Error('Missing multipart boundary'));
    }
    const boundary = match[1] || match[2];
    const boundaryBuf = Buffer.from(`--${boundary}`);

    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        aborted = true;
        reject(new Error('File size exceeds limit (250MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('error', (err) => {
      if (!aborted) reject(err);
    });

    req.on('end', () => {
      if (aborted) return;
      try {
        const buffer = Buffer.concat(chunks);
        const fields = {};
        const files = [];

        let pos = buffer.indexOf(boundaryBuf);
        if (pos === -1) {
          return resolve({ fields, files });
        }

        while (pos !== -1) {
          const partStart = pos + boundaryBuf.length;
          // End boundary "--"
          if (buffer.slice(partStart, partStart + 2).toString() === '--') {
            break;
          }

          // Skip leading CRLF after boundary
          const headerStart =
            buffer[partStart] === 0x0d && buffer[partStart + 1] === 0x0a
              ? partStart + 2
              : partStart;

          const headerEnd = buffer.indexOf(Buffer.from('\r\n\r\n'), headerStart);
          if (headerEnd === -1) break;

          const headerStr = buffer.slice(headerStart, headerEnd).toString('utf8');
          const bodyStart = headerEnd + 4;

          const nextBoundary = buffer.indexOf(boundaryBuf, bodyStart);
          if (nextBoundary === -1) break;

          // Trim trailing \r\n before the next boundary
          let bodyEnd = nextBoundary;
          if (buffer[bodyEnd - 2] === 0x0d && buffer[bodyEnd - 1] === 0x0a) {
            bodyEnd -= 2;
          }

          const bodyBuf = buffer.slice(bodyStart, bodyEnd);
          const dispMatch = headerStr.match(/Content-Disposition:\s*form-data;\s*([^\r\n]+)/i);
          if (dispMatch) {
            const nameMatch = dispMatch[1].match(/name="([^"]+)"/i);
            const fileMatch = dispMatch[1].match(/filename="([^"]*)"/i);
            const mimeMatch = headerStr.match(/Content-Type:\s*([^\r\n]+)/i);

            const fieldName = nameMatch ? nameMatch[1] : 'field';
            if (fileMatch && fileMatch[1]) {
              files.push({
                fieldName,
                originalFilename: fileMatch[1],
                mimeType: mimeMatch ? mimeMatch[1].trim() : 'application/octet-stream',
                data: bodyBuf
              });
            } else if (!fileMatch) {
              fields[fieldName] = bodyBuf.toString('utf8');
            }
          }

          pos = nextBoundary;
        }

        resolve({ fields, files });
      } catch (err) {
        reject(err);
      }
    });
  });
}

module.exports = { parseMultipart, MAX_UPLOAD_BYTES };
