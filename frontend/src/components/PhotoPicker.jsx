import {metadata} from '../utils/source26'
import {gps} from 'exifr'
import {distance} from '../utils/reuse'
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

export default function PhotoPicker({ point, photo, setPhoto, preparing, setPreparing }) {
  const [cue,note]=useState("")
  const [camera,saveCamera]=useState(null)
  const km=point && distance(camera,{latitude:point[0],longitude:point[1]})
  const [error, setError] = useState('')
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const [dragging, setDragging] = useState(false)
  function choose(e) {
    const file = e.target.files[0]
    e.target.value = ''
    prepare(file)
  }
  async function prepare(file) {
    if (!file || preparing) return
    if (!file.type.startsWith('image/')) return setError('Choose an image file.')
    if (file.size > 25 * 1024 * 1024) return setError('Choose a photo under 25 MB.')
    setPreparing(true)
    setError('')
    try {
      const prepared=await preparePhoto(file)
      note(await metadata(file).catch(()=>""))
      saveCamera(await gps(file).catch(()=>null))
      setPhoto(prepared)
    } catch {
      setError('Could not read this photo. Try a JPEG or PNG.')
    } finally {
      setPreparing(false)
    }
  }

  return <div className="rf-photo">
    <strong>Photo <small>(optional)</small></strong>
    {photo && cue && <small role="status">{cue}. Please use the original camera image if available. This clue stays on this device.</small>}
    {photo && km>2 && <div role="alert">Check your pin. This photo’s GPS is {km.toFixed(1)} km away. Camera coordinates stay on this device. You can still submit.</div>}
    {photo && <div className="rf-row">
      <img src={preview || undefined} alt="Selected flood photo"/>
      <button type="button" disabled={preparing} onClick={() => setPhoto(null)}>Remove</button>
    </div>}
    <div className={'rf-drop' + (dragging ? ' dragging' : '')}
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        if (!e.currentTarget.closest('fieldset').disabled) prepare(e.dataTransfer.files[0])
      }}>
      <svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true">
        <rect x="2" y="3" width="20" height="18" rx="4"/><circle cx="8" cy="9" r="2"/>
        <path d="m3 18 5-5 3 3 5-6 6 7"/>
      </svg>
      <span>Drop a photo here or choose a file</span>
      <div className="rf-choices">
      <label>Take photo<input type="file" accept="image/*" capture="environment" disabled={preparing} onChange={choose}/></label>
      <label>Upload photo<input type="file" accept="image/*" disabled={preparing} onChange={choose}/></label>
    </div>
    </div>
    {preparing && <span role="status">Preparing photo…</span>}
    {error && <div role="alert">{error}</div>}
  </div>
}
