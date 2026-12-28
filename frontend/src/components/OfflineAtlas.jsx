import React from 'react'
import {GeoJSON,CircleMarker,Tooltip,ScaleControl} from 'react-leaflet'
import {feature} from 'topojson-client'
import atlas from 'world-atlas/land-110m.json'

const land=feature(atlas,atlas.objects.land)
export default function OfflineAtlas({places,choose}){
  return <>
    <GeoJSON data={land} interactive={false} attribution="Natural Earth · overview only"
      style={{color:'#577b84',weight:1,fillColor:'#e3ecda',fillOpacity:1}}/>
    <ScaleControl imperial={false}/>
    {places.map(p=><CircleMarker key={p.name} center={p.point} radius={6}
      eventHandlers={{click:e=>{e.originalEvent?.stopPropagation();choose(p)}}}
      pathOptions={{color:'#105bb3',fillOpacity:1,bubblingMouseEvents:false}}>
      <Tooltip permanent direction="top">{p.name}</Tooltip>
    </CircleMarker>)}
  </>
}
