import React, { useState, useRef } from 'react';
import {
  Upload,
  Download,
  Lock,
  Zap,
  ImageIcon,
  Activity,
  ShieldCheck,
  ShieldAlert
} from 'lucide-react';

const QuantumImageCompression = () => {
  const [image, setImage] = useState(null);
  const [processedImage, setProcessedImage] = useState(null);
  const [strategicMask, setStrategicMask] = useState(null);
  const [compressionRatio, setCompressionRatio] = useState(0);
  const [securityLevel, setSecurityLevel] = useState(256);
  const [processing, setProcessing] = useState(false);
  const [stats, setStats] = useState(null);
  const [priorityLevel, setPriorityLevel] = useState(3);
  const [compressedData, setCompressedData] = useState(null);

  // QKD & Encryption state
  const [qkdStats, setQkdStats] = useState(null);
  const [encryptionStats, setEncryptionStats] = useState(null);
  const [cipherPayload, setCipherPayload] = useState(null);
  const [qkdAlert, setQkdAlert] = useState(null);

  const canvasRef = useRef(null);
  const maskCanvasRef = useRef(null);
  const outputCanvasRef = useRef(null);

  // ===================== Quantum State Simulator (fixed) =====================
  class QuantumState {
    constructor(qubits) {
      this.qubits = qubits;
      this.stateSize = Math.pow(2, qubits);
    }
    // Now actually random: uniform outcome in [0, stateSize-1]
    measure() {
      return Math.floor(Math.random() * this.stateSize);
    }
  }

  // ===================== QKD (BB84-style) Simulator =====================
  const randomBits = (length) => {
    const bits = new Uint8Array(length);
    for (let i = 0; i < length; i++) bits[i] = Math.random() < 0.5 ? 0 : 1;
    return bits;
  };

  const simulateQKD = (desiredKeyBits = 256) => {
    const totalBits = desiredKeyBits * 4; // oversample
    const aliceBits = randomBits(totalBits);
    const aliceBases = randomBits(totalBits);
    const bobBases = randomBits(totalBits);

    const bobBits = new Uint8Array(totalBits);
    for (let i = 0; i < totalBits; i++) {
      if (aliceBases[i] === bobBases[i]) {
        bobBits[i] = aliceBits[i];
      } else {
        bobBits[i] = Math.random() < 0.5 ? 0 : 1;
      }
    }

    const siftedAlice = [];
    const siftedBob = [];
    for (let i = 0; i < totalBits; i++) {
      if (aliceBases[i] === bobBases[i]) {
        siftedAlice.push(aliceBits[i]);
        siftedBob.push(bobBits[i]);
      }
    }

    const siftedLength = siftedAlice.length;
    if (siftedLength < desiredKeyBits + 32) {
      return {
        success: false,
        reason: 'Insufficient sifted bits in QKD session',
        errorRate: 0,
        keyBits: []
      };
    }

    const checkLength = Math.min(32, Math.floor(siftedLength / 2));
    let errors = 0;
    for (let i = 0; i < checkLength; i++) {
      if (siftedAlice[i] !== siftedBob[i]) errors++;
    }
    const errorRate = errors / checkLength;
    const threshold = 0.11; // typical BB84 QBER threshold

    if (errorRate > threshold) {
      return {
        success: false,
        reason: 'Potential eavesdropping detected (QBER too high)',
        errorRate,
        keyBits: []
      };
    }

    const remainingBits = siftedAlice.slice(checkLength);
    const keyBits = remainingBits.slice(0, desiredKeyBits);

    return {
      success: true,
      errorRate,
      keyBits,
      siftedLength,
      rawLength: totalBits
    };
  };

  const bitsToBytes = (bitsArray) => {
    const byteLength = Math.ceil(bitsArray.length / 8);
    const bytes = new Uint8Array(byteLength);
    for (let i = 0; i < bitsArray.length; i++) {
      const byteIndex = Math.floor(i / 8);
      const bitIndex = 7 - (i % 8);
      bytes[byteIndex] |= bitsArray[i] << bitIndex;
    }
    return bytes;
  };

  const arrayBufferToBase64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return window.btoa(binary);
  };

  const base64ToUint8Array = (base64) => {
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  };

  const deriveAesKeyFromQKDBits = async (keyBits, secLevel) => {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Web Crypto API not available in this environment');
    }

    const keyBytes = bitsToBytes(keyBits);
    const hash = await window.crypto.subtle.digest('SHA-256', keyBytes);

    const length = secLevel === 128 ? 128 : 256;
    const rawKey = length === 128 ? hash.slice(0, 16) : hash; // 16 bytes vs 32 bytes

    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      rawKey,
      { name: 'AES-GCM', length },
      false,
      ['encrypt', 'decrypt']
    );

    return cryptoKey;
  };

  const encryptCompressedPayload = async (compressed, cryptoKey) => {
    const encoder = new TextEncoder();
    const plaintext = encoder.encode(JSON.stringify(compressed));
    const iv = window.crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV

    const ciphertextBuffer = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      plaintext
    );

    const ciphertext = arrayBufferToBase64(ciphertextBuffer);
    const ivB64 = arrayBufferToBase64(iv.buffer);

    return { ciphertext, iv: ivB64, plaintextSize: plaintext.byteLength };
  };

  const decryptCompressedPayload = async (payload, cryptoKey) => {
    const { ciphertext, iv } = payload;
    const cipherBytes = base64ToUint8Array(ciphertext);
    const ivBytes = base64ToUint8Array(iv);

    const plaintextBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      cryptoKey,
      cipherBytes
    );

    const decoder = new TextDecoder();
    const jsonStr = decoder.decode(new Uint8Array(plaintextBuffer));
    return JSON.parse(jsonStr);
  };

  // ===================== Strategic Region Detection =====================
  const detectStrategicRegions = (imageData, priorityLevel) => {
    const { width, height, data } = imageData;
    const strategic = new Uint8Array(width * height);

    // Grayscale (approx. luminance)
    const gray = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const R = data[idx];
      const G = data[idx + 1];
      const B = data[idx + 2];
      gray[i] = 0.299 * R + 0.587 * G + 0.114 * B;
    }

    // Sobel edge detection
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let gx = 0,
          gy = 0;

        for (let ky = -1; ky <= 1; ky++) {
          for (let kx = -1; kx <= 1; kx++) {
            const idx = (y + ky) * width + (x + kx);
            const pixel = gray[idx];

            // Sobel X
            if (kx === -1) gx -= pixel * (ky === 0 ? 2 : 1);
            if (kx === 1) gx += pixel * (ky === 0 ? 2 : 1);

            // Sobel Y
            if (ky === -1) gy -= pixel * (kx === 0 ? 2 : 1);
            if (ky === 1) gy += pixel * (kx === 0 ? 2 : 1);
          }
        }

        const magnitude = Math.sqrt(gx * gx + gy * gy);
        const threshold = 40 * (4 - priorityLevel);
        const idx = y * width + x;

        if (magnitude > threshold * 1.5) {
          strategic[idx] = 3; // critical
        } else if (magnitude > threshold) {
          strategic[idx] = 2; // high-value
        } else {
          strategic[idx] = 1; // background
        }
      }
    }

    // Morphological dilation around critical regions
    const dilated = new Uint8Array(strategic);
    const radius = Math.max(2, priorityLevel);

    for (let y = radius; y < height - radius; y++) {
      for (let x = radius; x < width - radius; x++) {
        if (strategic[y * width + x] === 3) {
          for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist <= radius) {
                const targetIdx = (y + dy) * width + (x + dx);
                dilated[targetIdx] = Math.max(dilated[targetIdx], 2);
              }
            }
          }
        }
      }
    }

    return dilated;
  };

  // ===================== DCT / IDCT =====================
  const dct2D = (block, blockSize) => {
    const result = [];
    for (let u = 0; u < blockSize; u++) {
      for (let v = 0; v < blockSize; v++) {
        let sum = 0;
        for (let x = 0; x < blockSize; x++) {
          for (let y = 0; y < blockSize; y++) {
            const idx = x * blockSize + y;
            if (idx < block.length) {
              sum +=
                block[idx] *
                Math.cos(((2 * x + 1) * u * Math.PI) / (2 * blockSize)) *
                Math.cos(((2 * y + 1) * v * Math.PI) / (2 * blockSize));
            }
          }
        }
        const cu = u === 0 ? 1 / Math.sqrt(2) : 1;
        const cv = v === 0 ? 1 / Math.sqrt(2) : 1;
        result.push((sum * cu * cv) / 4);
      }
    }
    return result;
  };

  const idct2D = (coeffs, blockSize) => {
    const result = [];
    for (let x = 0; x < blockSize; x++) {
      for (let y = 0; y < blockSize; y++) {
        let sum = 0;
        for (let u = 0; u < blockSize; u++) {
          for (let v = 0; v < blockSize; v++) {
            const idx = u * blockSize + v;
            if (idx < coeffs.length) {
              const cu = u === 0 ? 1 / Math.sqrt(2) : 1;
              const cv = v === 0 ? 1 / Math.sqrt(2) : 1;
              sum +=
                cu *
                cv *
                coeffs[idx] *
                Math.cos(((2 * x + 1) * u * Math.PI) / (2 * blockSize)) *
                Math.cos(((2 * y + 1) * v * Math.PI) / (2 * blockSize));
            }
          }
        }
        result.push(sum / 4);
      }
    }
    return result;
  };

  // ===================== Quantum-Inspired Compression (YCbCr-aware) =====================
  const getQuantParams = (avgPriority, channelType) => {
    // ChannelType: 'Y', 'Cb', 'Cr'
    let baseCritical, baseHigh, baseBg;
    if (channelType === 'Y') {
      baseCritical = 4;
      baseHigh = 10;
      baseBg = 20;
    } else {
      // chroma can be more heavily quantized
      baseCritical = 8;
      baseHigh = 16;
      baseBg = 32;
    }

    let quantStep;
    let keepRatio;
    if (avgPriority >= 2.5) {
      quantStep = baseCritical;
      keepRatio = 0.85;
    } else if (avgPriority >= 1.5) {
      quantStep = baseHigh;
      keepRatio = 0.55;
    } else {
      quantStep = baseBg;
      keepRatio = 0.35;
    }
    return { quantStep, keepRatio };
  };

  const quantumCompress = (channel, priority, width, height, channelType) => {
    const compressed = [];
    const blockSize = 8;

    const state = new QuantumState(3);
    const noiseScale = channelType === 'Y' ? 0.08 : 0.15;

    for (let y = 0; y < height; y += blockSize) {
      for (let x = 0; x < width; x += blockSize) {
        const block = [];
        let totalPriority = 0;
        let count = 0;

        for (let by = 0; by < blockSize; by++) {
          for (let bx = 0; bx < blockSize; bx++) {
            const px = x + bx;
            const py = y + by;
            if (px < width && py < height) {
              const idx = py * width + px;
              block.push(channel[idx]);
              totalPriority += priority[idx];
              count++;
            }
          }
        }

        const avgPriority = totalPriority / count;
        const dctCoeffs = dct2D(block, blockSize);
        const { quantStep, keepRatio } = getQuantParams(avgPriority, channelType);

        const quantized = dctCoeffs.map((coeff, i) => {
          const raw = coeff / quantStep;
          const sample = state.measure(); // 0..7
          const quantumNoise = (sample / 7.0 - 0.5) * noiseScale;
          const noisy = raw + quantumNoise;

          if (i > blockSize * blockSize * keepRatio) {
            return 0;
          }
          return Math.round(noisy);
        });

        compressed.push({
          coeffs: quantized,
          quantStep,
          priority: avgPriority,
          x,
          y
        });
      }
    }

    return compressed;
  };

  const quantumDecompress = (compressed, width, height) => {
    const blockSize = 8;
    const decompressed = new Float32Array(width * height);

    compressed.forEach((block) => {
      const dequantized = block.coeffs.map((c) => c * block.quantStep);
      const spatial = idct2D(dequantized, blockSize);

      for (let by = 0; by < blockSize; by++) {
        for (let bx = 0; bx < blockSize; bx++) {
          const px = block.x + bx;
          const py = block.y + by;
          if (px < width && py < height) {
            const spatialIdx = by * blockSize + bx;
            if (spatialIdx < spatial.length) {
              const idx = py * width + px;
              decompressed[idx] = spatial[spatialIdx];
            }
          }
        }
      }
    });

    return decompressed;
  };

  // ===================== Compression / Decompression (YCbCr) =====================
  const compressImage = async (imageData, strategic) => {
    const { width, height, data } = imageData;
    const pixels = width * height;

    const Y = new Float32Array(pixels);
    const Cb = new Float32Array(pixels);
    const Cr = new Float32Array(pixels);

    for (let i = 0; i < pixels; i++) {
      const idx = i * 4;
      const R = data[idx];
      const G = data[idx + 1];
      const B = data[idx + 2];

      // BT.601 YCbCr
      const y = 0.299 * R + 0.587 * G + 0.114 * B;
      const cb = -0.168736 * R - 0.331264 * G + 0.5 * B + 128;
      const cr = 0.5 * R - 0.418688 * G - 0.081312 * B + 128;

      Y[i] = y;
      Cb[i] = cb;
      Cr[i] = cr;
    }

    const compressedY = quantumCompress(Y, strategic, width, height, 'Y');
    const compressedCb = quantumCompress(Cb, strategic, width, height, 'Cb');
    const compressedCr = quantumCompress(Cr, strategic, width, height, 'Cr');

    let totalCoeffs = 0;
    [compressedY, compressedCb, compressedCr].forEach((blocks) => {
      blocks.forEach((b) => {
        totalCoeffs += b.coeffs.filter((c) => c !== 0).length;
      });
    });

    const originalSize = pixels * 3; // 3 channels
    const compressedSize = Math.max(totalCoeffs, 1);
    const ratio = (originalSize / compressedSize).toFixed(2);

    return {
      width,
      height,
      Y: compressedY,
      Cb: compressedCb,
      Cr: compressedCr,
      ratio
    };
  };

  const decompressImage = (compressed) => {
    const { width, height, Y, Cb, Cr } = compressed;

    const yChannel = quantumDecompress(Y, width, height);
    const cbChannel = quantumDecompress(Cb, width, height);
    const crChannel = quantumDecompress(Cr, width, height);

    const imageData = new ImageData(width, height);

    for (let i = 0; i < width * height; i++) {
      const y = yChannel[i];
      const cb = cbChannel[i] - 128;
      const cr = crChannel[i] - 128;

      // Inverse BT.601
      let R = y + 1.402 * cr;
      let G = y - 0.344136 * cb - 0.714136 * cr;
      let B = y + 1.772 * cb;

      R = Math.max(0, Math.min(255, Math.round(R)));
      G = Math.max(0, Math.min(255, Math.round(G)));
      B = Math.max(0, Math.min(255, Math.round(B)));

      const idx = i * 4;
      imageData.data[idx] = R;
      imageData.data[idx + 1] = G;
      imageData.data[idx + 2] = B;
      imageData.data[idx + 3] = 255;
    }

    return imageData;
  };

  // ===================== Image Upload / Download =====================
  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');

        const maxSize = 512;
        let width = img.width;
        let height = img.height;

        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = (height / width) * maxSize;
            width = maxSize;
          } else {
            width = (width / height) * maxSize;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        setImage(imageData);
        setProcessedImage(null);
        setStats(null);
        setCompressedData(null);
        setQkdStats(null);
        setEncryptionStats(null);
        setCipherPayload(null);
        setQkdAlert(null);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const downloadResult = () => {
    if (!outputCanvasRef.current) return;

    try {
      outputCanvasRef.current.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `quantum_compressed_${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 'image/png');
    } catch (error) {
      console.error('Download error:', error);
      alert('Error downloading image. Please try again.');
    }
  };

  // ===================== Core Pipeline =====================
  const processImage = async () => {
    if (!image) return;
    setProcessing(true);
    setQkdAlert(null);

    await new Promise((resolve) => setTimeout(resolve, 50));

    try {
      // 1) Strategic segmentation
      const strategic = detectStrategicRegions(image, priorityLevel);
      setStrategicMask(strategic);

      const maskCanvas = maskCanvasRef.current;
      const maskCtx = maskCanvas.getContext('2d');
      maskCanvas.width = image.width;
      maskCanvas.height = image.height;

      const maskImageData = new ImageData(image.width, image.height);
      for (let i = 0; i < strategic.length; i++) {
        const priority = strategic[i];
        maskImageData.data[i * 4] = priority === 3 ? 255 : priority === 2 ? 255 : 100;
        maskImageData.data[i * 4 + 1] = priority === 2 ? 200 : priority === 1 ? 255 : 50;
        maskImageData.data[i * 4 + 2] = priority === 1 ? 100 : 0;
        maskImageData.data[i * 4 + 3] = 180;
      }
      maskCtx.putImageData(maskImageData, 0, 0);

      // 2) Quantum-inspired YCbCr compression
      const compressed = await compressImage(image, strategic);
      setCompressedData(compressed);
      setCompressionRatio(compressed.ratio);

      // 3) QKD key agreement
      const desiredBits = securityLevel === 128 ? 128 : 256; // map 512 to 256
      const qkdResult = simulateQKD(desiredBits);

      if (!qkdResult.success) {
        setQkdAlert({
          type: 'danger',
          message: qkdResult.reason || 'QKD session failed'
        });
        setQkdStats({
          errorRate: (qkdResult.errorRate * 100).toFixed(2),
          success: false
        });
        throw new Error(qkdResult.reason || 'QKD failed');
      }

      setQkdStats({
        success: true,
        errorRate: (qkdResult.errorRate * 100).toFixed(2),
        siftedLength: qkdResult.siftedLength,
        keyBits: qkdResult.keyBits.length
      });

      const cryptoKey = await deriveAesKeyFromQKDBits(qkdResult.keyBits, securityLevel);

      // 4) Encrypt compressed data
      const encrypted = await encryptCompressedPayload(compressed, cryptoKey);
      setCipherPayload(encrypted);

      setEncryptionStats({
        algo: 'AES-GCM',
        securityLevel,
        cipherSize: encrypted.ciphertext.length,
        plaintextSize: encrypted.plaintextSize
      });

      // 5) Decrypt & reconstruct
      const decryptedCompressed = await decryptCompressedPayload(encrypted, cryptoKey);
      const decompressed = decompressImage(decryptedCompressed);
      setProcessedImage(decompressed);

      const outputCanvas = outputCanvasRef.current;
      const outputCtx = outputCanvas.getContext('2d');
      outputCanvas.width = decompressed.width;
      outputCanvas.height = decompressed.height;
      outputCtx.putImageData(decompressed, 0, 0);

      // 6) Quality metrics
      let mse = 0;
      let strategicMSE = 0;
      let strategicPixels = 0;
      let backgroundMSE = 0;
      let backgroundPixels = 0;

      for (let i = 0; i < image.data.length; i += 4) {
        const pixelIdx = i / 4;
        const diff =
          Math.pow(image.data[i] - decompressed.data[i], 2) +
          Math.pow(image.data[i + 1] - decompressed.data[i + 1], 2) +
          Math.pow(image.data[i + 2] - decompressed.data[i + 2], 2);

        mse += diff;
        if (strategic[pixelIdx] >= 2) {
          strategicMSE += diff;
          strategicPixels++;
        } else {
          backgroundMSE += diff;
          backgroundPixels++;
        }
      }

      mse /= (image.data.length / 4) * 3;
      strategicMSE /= (strategicPixels * 3 || 1);
      backgroundMSE /= (backgroundPixels * 3 || 1);

      const psnr = 20 * Math.log10(255 / Math.sqrt(mse));
      const strategicPSNR = 20 * Math.log10(255 / Math.sqrt(strategicMSE));
      const backgroundPSNR = 20 * Math.log10(255 / Math.sqrt(backgroundMSE));

      setStats({
        psnr: psnr.toFixed(2),
        strategicPSNR: strategicPSNR.toFixed(2),
        backgroundPSNR: backgroundPSNR.toFixed(2),
        strategicRegions: (
          (strategicPixels / (image.width * image.height)) *
          100
        ).toFixed(1)
      });

      setQkdAlert({
        type: 'success',
        message: 'QKD session successful. No eavesdropping detected.'
      });
    } catch (error) {
      console.error('Processing error:', error);
      if (!qkdAlert) {
        alert(
          'Error in secure compression pipeline. Try a different browser (with Web Crypto support) or a smaller image.'
        );
      }
    } finally {
      setProcessing(false);
    }
  };

  // ===================== UI =====================

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-lg shadow-2xl p-8 border border-blue-500/30">
          <div className="flex items-center gap-3 mb-6">
            <Zap className="text-blue-400" size={32} />
            <h1 className="text-3xl font-bold text-white">
              Quantum Strategic Image Compression with QKD Security
            </h1>
          </div>

          <p className="text-gray-300 mb-6">
            Hybrid quantum-inspired YCbCr compression with strategic region
            prioritisation, quantum key distribution (QKD) and AES-GCM encryption
            for secure, bandwidth-optimised strategic imaging.
          </p>

          {/* Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <div className="bg-slate-700/50 rounded-lg p-4">
              <label className="flex items-center gap-2 text-white mb-2">
                <Activity size={20} className="text-blue-400" />
                Priority Sensitivity
              </label>
              <input
                type="range"
                min="1"
                max="3"
                value={priorityLevel}
                onChange={(e) => setPriorityLevel(Number(e.target.value))}
                className="w-full"
              />
              <div className="text-sm text-gray-300 mt-1">
                Level {priorityLevel}:{' '}
                {priorityLevel === 3
                  ? 'High (Max Detection)'
                  : priorityLevel === 2
                  ? 'Medium (Balanced)'
                  : 'Low (Min Detection)'}
              </div>
            </div>

            <div className="bg-slate-700/50 rounded-lg p-4">
              <label className="flex items-center gap-2 text-white mb-2">
                <Lock size={20} className="text-green-400" />
                Security Level (QKD + AES)
              </label>
              <select
                value={securityLevel}
                onChange={(e) => setSecurityLevel(Number(e.target.value))}
                className="w-full bg-slate-600 text-white rounded px-3 py-2"
              >
                <option value={128}>128-bit (Standard)</option>
                <option value={256}>256-bit (Enhanced)</option>
                <option value={512}>512-bit (Max – mapped to AES-256)</option>
              </select>
              <div className="text-xs text-gray-400 mt-1">
                QKD-derived key → AES-GCM session encryption.
              </div>
            </div>

            <div className="bg-slate-700/50 rounded-lg p-4">
              <label className="flex items-center gap-2 text-white mb-2">
                <ImageIcon size={20} className="text-purple-400" />
                Upload Image
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="w-full text-sm text-gray-300 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
              />
            </div>
          </div>

          {/* Buttons */}
          <div className="flex flex-wrap gap-4 mb-6">
            <button
              onClick={processImage}
              disabled={!image || processing}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-semibold transition-colors"
            >
              <Zap size={20} />
              {processing ? 'Processing Secure Pipeline...' : 'Compress, QKD & Secure'}
            </button>

            {processedImage && (
              <button
                onClick={downloadResult}
                className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg font-semibold transition-colors"
              >
                <Download size={20} />
                Download Result
              </button>
            )}
          </div>

          {/* QKD Alerts */}
          {qkdAlert && (
            <div
              className={`mb-6 flex items-center gap-3 rounded-lg px-4 py-3 text-sm ${
                qkdAlert.type === 'success'
                  ? 'bg-emerald-900/40 border border-emerald-500/50 text-emerald-200'
                  : 'bg-red-900/40 border border-red-500/50 text-red-200'
              }`}
            >
              {qkdAlert.type === 'success' ? (
                <ShieldCheck size={20} />
              ) : (
                <ShieldAlert size={20} />
              )}
              <span>{qkdAlert.message}</span>
            </div>
          )}

          {/* Stats */}
          {(stats || qkdStats || encryptionStats) && (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 mb-6">
              {stats && (
                <>
                  <div className="bg-blue-900/30 rounded-lg p-4 border border-blue-500/30">
                    <div className="text-sm text-gray-400 mb-1">Compression</div>
                    <div className="text-2xl font-bold text-blue-400">
                      {compressionRatio}:1
                    </div>
                  </div>
                  <div className="bg-green-900/30 rounded-lg p-4 border border-green-500/30">
                    <div className="text-sm text-gray-400 mb-1">Overall PSNR</div>
                    <div className="text-2xl font-bold text-green-400">
                      {stats.psnr} dB
                    </div>
                  </div>
                  <div className="bg-purple-900/30 rounded-lg p-4 border border-purple-500/30">
                    <div className="text-sm text-gray-400 mb-1">Strategic PSNR</div>
                    <div className="text-2xl font-bold text-purple-400">
                      {stats.strategicPSNR} dB
                    </div>
                  </div>
                  <div className="bg-orange-900/30 rounded-lg p-4 border border-orange-500/30">
                    <div className="text-sm text-gray-400 mb-1">Background PSNR</div>
                    <div className="text-2xl font-bold text-orange-400">
                      {stats.backgroundPSNR} dB
                    </div>
                  </div>
                </>
              )}

              {qkdStats && (
                <div className="bg-slate-900/40 rounded-lg p-4 border border-cyan-500/40">
                  <div className="text-sm text-gray-400 mb-1">QKD Session</div>
                  <div className="text-sm text-cyan-200">
                    {qkdStats.success ? 'Secure' : 'Failed'}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    Error rate: {qkdStats.errorRate}% <br />
                    Sifted bits: {qkdStats.siftedLength || '-'} <br />
                    Key bits: {qkdStats.keyBits || '-'}
                  </div>
                </div>
              )}

              {encryptionStats && (
                <div className="bg-slate-900/40 rounded-lg p-4 border border-amber-500/40">
                  <div className="text-sm text-gray-400 mb-1">Encryption</div>
                  <div className="text-sm text-amber-200">
                    {encryptionStats.algo} ({encryptionStats.securityLevel}-bit mode)
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    Ciphertext length: {encryptionStats.cipherSize} chars <br />
                    Plaintext size: {encryptionStats.plaintextSize} bytes
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Canvases */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-slate-700/30 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3">Original Image</h3>
              <canvas
                ref={canvasRef}
                className="w-full border border-gray-600 rounded bg-slate-900"
              />
              {image && (
                <div className="mt-2 text-xs text-gray-400">
                  Size: {image.width} × {image.height}
                </div>
              )}
            </div>

            <div className="bg-slate-700/30 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3">Strategic Regions</h3>
              <canvas
                ref={maskCanvasRef}
                className="w-full border border-gray-600 rounded bg-slate-900"
              />
              <div className="mt-2 text-xs text-gray-400 space-y-1">
                <div>
                  <span className="text-red-400">■</span> Critical (lowest compression)
                </div>
                <div>
                  <span className="text-orange-400">■</span> High-value (medium compression)
                </div>
                <div>
                  <span className="text-green-400">■</span> Background (highest compression)
                </div>
                {stats && (
                  <div className="pt-1">
                    Strategic coverage: {stats.strategicRegions}%
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-700/30 rounded-lg p-4">
              <h3 className="text-white font-semibold mb-3">
                Secure Reconstructed Image
              </h3>
              <canvas
                ref={outputCanvasRef}
                className="w-full border border-gray-600 rounded bg-slate-900"
              />
              {cipherPayload && (
                <div className="mt-2 text-xs text-gray-400 break-all">
                  Cipher (preview, base64):{' '}
                  <span className="text-gray-500">
                    {cipherPayload.ciphertext.slice(0, 64)}...
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Pipeline Description */}
          <div className="mt-6 bg-slate-700/30 rounded-lg p-4">
            <h3 className="text-white font-semibold mb-3">Secure Pipeline</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-300">
              <div>
                <div className="font-semibold text-blue-400 mb-1">
                  1. Strategic Segmentation
                </div>
                <ul className="space-y-1 ml-4">
                  <li>• Sobel edge detection on luminance</li>
                  <li>• Priority classification (1–3)</li>
                  <li>• Morphological dilation of critical zones</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-green-400 mb-1">
                  2. Quantum-Inspired YCbCr Compression
                </div>
                <ul className="space-y-1 ml-4">
                  <li>• Y/Cb/Cr transform</li>
                  <li>• 8×8 DCT with priority-aware quantization</li>
                  <li>• Quantum-state noise injection</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-purple-400 mb-1">
                  3. QKD + AES-GCM Security
                </div>
                <ul className="space-y-1 ml-4">
                  <li>• BB84-style QKD with QBER check</li>
                  <li>• SHA-256 key derivation</li>
                  <li>• AES-GCM encryption of compressed payload</li>
                </ul>
              </div>
              <div>
                <div className="font-semibold text-orange-400 mb-1">
                  4. Reconstruction & Evaluation
                </div>
                <ul className="space-y-1 ml-4">
                  <li>• Decryption & inverse DCT</li>
                  <li>• YCbCr → RGB conversion</li>
                  <li>• PSNR (overall / strategic / background)</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuantumImageCompression;
