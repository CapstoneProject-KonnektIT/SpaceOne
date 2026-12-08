import { useCallback, useEffect, useRef, useState } from 'react';
import { Upload, RotateCcw, RotateCw, RefreshCw, Trash2, X, ZoomIn } from 'lucide-react';

const ACCEPTED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const PREVIEW_SIZE = 280;
const EXPORT_SIZE = 512;

const drawAvatarCanvas = (canvas, image, { zoom, rotationDeg, offsetX, offsetY }, size) => {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = size;
  canvas.height = size;
  ctx.clearRect(0, 0, size, size);

  if (!image) {
    ctx.fillStyle = '#0f172a14';
    ctx.fillRect(0, 0, size, size);
    return;
  }

  const ratio = size / PREVIEW_SIZE;
  const baseScale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const effectiveScale = baseScale * zoom;

  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  ctx.translate(size / 2 + offsetX * ratio, size / 2 + offsetY * ratio);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(effectiveScale, effectiveScale);
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
  ctx.restore();
};

const AvatarEditorModal = ({
  open,
  hasExistingAvatar = false,
  onClose,
  onSave,
  onRemove
}) => {
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, baseX: 0, baseY: 0 });

  const [imageEl, setImageEl] = useState(null);
  const [sourceMime, setSourceMime] = useState('image/png');
  const [sourceName, setSourceName] = useState('avatar.png');
  const [zoom, setZoom] = useState(1);
  const [baseRotate, setBaseRotate] = useState(0);
  const [fineRotate, setFineRotate] = useState(0);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const resetTransforms = useCallback(() => {
    setZoom(1);
    setBaseRotate(0);
    setFineRotate(0);
    setOffsetX(0);
    setOffsetY(0);
  }, []);

  const totalRotation = baseRotate + fineRotate;

  useEffect(() => {
    if (!open) return;
    drawAvatarCanvas(
      canvasRef.current,
      imageEl,
      { zoom, rotationDeg: totalRotation, offsetX, offsetY },
      PREVIEW_SIZE
    );
  }, [open, imageEl, zoom, totalRotation, offsetX, offsetY]);

  if (!open) return null;

  const loadFile = (file) => {
    setError('');
    if (!file) return;
    const type = String(file.type || '').toLowerCase();
    if (!ACCEPTED_MIME_TYPES.includes(type)) {
      setError('Unsupported file format. Please choose a PNG, JPEG, or WEBP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image is too large (max 5 MB input).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setImageEl(img);
        setSourceMime(type === 'image/jpeg' ? 'image/jpeg' : type === 'image/webp' ? 'image/webp' : 'image/png');
        setSourceName(file.name || 'avatar.png');
        resetTransforms();
      };
      img.onerror = () => {
        setError('Unable to decode this image file.');
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      setError('Failed to read image file.');
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e) => {
    if (!imageEl) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offsetX,
      baseY: offsetY
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active || !imageEl) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffsetX(Math.max(-220, Math.min(220, dragRef.current.baseX + dx)));
    setOffsetY(Math.max(-220, Math.min(220, dragRef.current.baseY + dy)));
  };

  const handlePointerUp = (e) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    }
  };

  const handleSave = async () => {
    if (!imageEl) {
      setError('Choose or drop an image first.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const exportCanvas = document.createElement('canvas');
      drawAvatarCanvas(
        exportCanvas,
        imageEl,
        { zoom, rotationDeg: totalRotation, offsetX, offsetY },
        EXPORT_SIZE
      );
      const exportMime = sourceMime === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      const dataUrl = exportCanvas.toDataURL(exportMime, 0.92);
      const ext = exportMime === 'image/jpeg' ? '.jpg' : '.png';
      const baseName = sourceName.replace(/\.[^.]+$/, '') || 'avatar';
      await onSave({
        fileName: `${baseName}${ext}`,
        mimeType: exportMime,
        contentBase64: dataUrl
      });
      setImageEl(null);
      resetTransforms();
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to save profile picture.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!onRemove) return;
    setError('');
    setSaving(true);
    try {
      await onRemove();
      setImageEl(null);
      resetTransforms();
      onClose();
    } catch (err) {
      setError(err.message || 'Unable to remove profile picture.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-editor-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1050,
        background: 'rgba(15, 23, 42, 0.58)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem'
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 480,
          padding: '1.25rem 1.35rem',
          background: 'var(--color-surface, #fff)',
          borderRadius: 'var(--radius-lg, 12px)',
          border: '1px solid var(--color-border)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
          <div>
            <h2 id="avatar-editor-title" style={{ margin: 0, fontSize: '1.08rem', fontWeight: 700 }}>
              Edit Profile Picture
            </h2>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
              Upload PNG, JPEG, or WEBP and adjust crop, zoom, and rotation.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={saving}
            aria-label="Close avatar editor"
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="alert-error" style={{ marginBottom: '0.75rem', fontSize: '0.84rem' }}>
            {error}
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            loadFile(e.dataTransfer.files?.[0]);
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.9rem',
            borderRadius: 'var(--radius-md, 10px)',
            border: dragOver ? '2px dashed var(--color-accent)' : '1px dashed var(--color-border)',
            background: 'var(--color-bg-subtle, rgba(148, 163, 184, 0.08))'
          }}
        >
          <div
            style={{
              width: PREVIEW_SIZE,
              height: PREVIEW_SIZE,
              borderRadius: '50%',
              overflow: 'hidden',
              border: '2px solid var(--color-border)',
              position: 'relative',
              cursor: imageEl ? 'grab' : 'pointer',
              background: 'var(--color-surface)'
            }}
            onClick={() => {
              if (!imageEl) fileInputRef.current?.click();
            }}
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_SIZE}
              height={PREVIEW_SIZE}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }}
            />
            {!imageEl && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  color: 'var(--color-text-muted)',
                  fontSize: '0.82rem',
                  textAlign: 'center',
                  padding: '1rem'
                }}
              >
                <Upload size={24} />
                <span>Drop an image here or click to choose</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              loadFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            style={{ display: 'none' }}
            aria-label="Choose profile picture file"
          />

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={saving}
          >
            <Upload size={14} />
            <span>{imageEl ? 'Choose Another Image' : 'Choose Image'}</span>
          </button>
        </div>

        {imageEl && (
          <div style={{ marginTop: '0.9rem', display: 'grid', gap: '0.65rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem' }}>
              <ZoomIn size={15} />
              <span style={{ minWidth: 58 }}>Zoom ({zoom.toFixed(2)}x)</span>
              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem' }}>
              <RotateCw size={15} />
              <span style={{ minWidth: 58 }}>Tilt ({fineRotate}°)</span>
              <input
                type="range"
                min="-45"
                max="45"
                step="1"
                value={fineRotate}
                onChange={(e) => setFineRotate(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </label>

            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setBaseRotate((r) => r - 90)}
              >
                <RotateCcw size={14} />
                <span>-90°</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setBaseRotate((r) => r + 90)}
              >
                <RotateCw size={14} />
                <span>+90°</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={resetTransforms}
              >
                <RefreshCw size={14} />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.5rem',
            marginTop: '1rem',
            flexWrap: 'wrap'
          }}
        >
          <div>
            {hasExistingAvatar && onRemove && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleRemove}
                disabled={saving}
                style={{ color: 'var(--color-danger, #dc2626)' }}
              >
                <Trash2 size={14} />
                <span>Remove Photo</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving || !imageEl}
            >
              {saving ? 'Uploading...' : 'Save Photo'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AvatarEditorModal;
