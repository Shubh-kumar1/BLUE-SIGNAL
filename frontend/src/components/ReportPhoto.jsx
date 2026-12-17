import React, { useEffect, useState } from 'react'
import { API_BASE_URL } from '../api/api'

export default function ReportPhoto({ path, title }) {
  const [photo, setPhoto] = useState(null)
  useEffect(() => {
    if (!/^\/(api\/posts\/\d+\/photo|uploads\/[\w.-]+)$/.test(path)) return
    const controller = new AbortController()
    let url
    fetch(API_BASE_URL + path, {
      signal: controller.signal,
      headers: { Authorization: 'Bearer ' + localStorage.getItem('token') },
      redirect: 'error'
    }).then(async response => {
      if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error()
      const blob = await response.blob()
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(blob)
        setPhoto({path,url})
      }
    }).catch(() => {
      if (!controller.signal.aborted) setPhoto({path,error:true})
    })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])
  if (!path || photo?.path !== path) return null
  return photo.error ? <span>Photo unavailable</span> :
    <img className="report-picture" src={photo.url} alt={'Photo attached to ' + title}/>
}
