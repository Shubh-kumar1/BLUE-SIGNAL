// Only the freshly authenticated response can authorize this one navigation.
// Session storage alone always requires server validation after reload.
let grant
export function rememberPractice({user,token,expires}){
  if(user?.practice!==true || !token || !Number.isSafeInteger(expires))return
  grant={role:user.role,token,expires,until:Date.now()+30000}
}
export function pendingPractice(role,token){
  const current=grant
  if(current && token===current.token && role===current.role && Date.now()<current.until &&
    Date.now()<current.expires*1000)return current.expires
  return null
}
export function consumePractice(role,token){
  const expires=pendingPractice(role,token)
  grant=undefined
  return expires
}
