export const event=()=>({addListener(fn){this.fire=fn;}});

// Parts of the extension API that most tests do not care about.
export const quiet=()=>({
 commands:{onCommand:event()},
 permissions:{onAdded:event(),onRemoved:event(),getAll:async()=>({origins:[]})},
 storage:{local:{get:async()=>({}),set:async()=>{}}},
 i18n:{getMessage:key=>key},
});
