// Chosen by the user in the side panel. Clients can read these but never change them.
export const defaults={pace:0,typing:0,keepSite:false,capture:false,highlights:true};
export const settings={...defaults};
const longest={pace:5000,typing:300};

export function change(name,value) {
  if(!Object.hasOwn(defaults,name) || typeof value!==typeof defaults[name]) return false;
  if(name in longest && !(Number.isInteger(value) && value>=0 && value<=longest[name])) return false;
  settings[name]=value;
  return true;
}
