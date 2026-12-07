(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory();
  else root.FrontierClassicMap=factory();
})(globalThis,function(){
  'use strict';
  // Original game board: Capstone base rules, 3rd English ed., pp. 5, 17.
  // Physical columns include rivers. onlineId follows Snellman's separate land/river labels.
  const rows = [
    'pmfldwpswflws',
    'drrpsrrdsrrd',
    'rrsrmrfrfrmrr',
    'fldrrwlrwrwp',
    'spwlspmdrrfsl',
    'mfrrdfrrrpmp',
    'rrrmrwrfrdsld',
    'dlprrrlsrmpm',
    'wsmlwfdpmrlfw'
  ];
  const types = {p:'plains',m:'mountains',f:'forest',l:'lakes',d:'desert',w:'wasteland',s:'swamp',r:'river'};
  // Printed pairs of piers, not every shore reachable with shipping.
  const piers = [
    'A3:C3 A7:C7 A11:C11',
    'B1:C3 B1:D1 B4:C3 B5:C7 B8:C7 B9:C11 B12:C11 B12:D12',
    'C5:D3 C5:D6 C5:E5 C9:D7 C11:D9',
    'D9:E8 D9:E11',
    'E4:G4 E8:G8',
    'F1:H1 F2:G4 F2:H2 F5:G4 F6:G8',
    'G6:H7 G6:I6 G10:H8',
    'H10:I9'
  ].join(' ').split(' ');
  function board(){
    let river=0;
    return rows.flatMap((row,r)=>{
      const letter=String.fromCharCode(65+r);
      let land=0;
      return Array.from(row,(ch,c)=>({
        id:letter+(c+1),onlineId:ch==='r'?'r'+river++:letter+(++land),
        q:c-Math.floor(r/2),r,terrain:types[ch],owner:null,building:null
      }));
    });
  }
  function bridgeSites(){
    return piers.map(pair=>{const [a,b]=pair.split(':');return {a,b};});
  }
  return Object.freeze({board,bridgeSites});
});
