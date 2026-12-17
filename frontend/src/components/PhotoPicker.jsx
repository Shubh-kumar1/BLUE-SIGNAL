import React, { useEffect, useState } from 'react'

// Re-encode locally to reduce mobile data use and discard camera metadata.
async function preparePhoto(file) {

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 1920 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.84))
    if (!blob || blob.size > 10 * 1024 * 1024) throw new Error()
    return new File([blob], 'flood.jpg', { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export default function PhotoPicker({ photo, setPhoto, preparing, setPreparing }) {
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function choose(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 25 * 1024 * 1024) return setError('Choose a photo under 25 MB.')
    setPreparing(true)
    setError('')
    try {
      setPhoto(await preparePhoto(file))
    } catch {
      setError('Could not read this photo. Try a JPEG or PNG.')
    } finally {
      setPreparing(false)
    }
  }

  return <div className="rf-photo">
    <strong>Photo <small>(optional)</small></strong>
    {photo && <div className="rf-row">
      <img src={preview || undefined} alt="Selected flood photo"/>
      <button type="button" disabled={preparing} onClick={() => setPhoto(null)}>Remove</button>
    </div>}
    <div className="rf-choices">
      <label>Take photo<input type="file" accept="image/*" capture="environment" disabled={preparing} onChange={choose}/></label>
      <label>Upload photo<input type="file" accept="image/*" disabled={preparing} onChange={choose}/></label>
    </div>
    {preparing && <span role="status">Preparing photo…</span>}
    {error && <div role="alert">{error}</div>}
  </div>
}
