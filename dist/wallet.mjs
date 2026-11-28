export const cardCatalogue = [
  {id:'tesco',name:'Tesco Clubcard',initials:'T',tone:'tesco',priced:true},
  {id:'sainsburys',name:'Sainsbury’s Nectar',initials:'N',tone:'nectar',priced:true},
  {id:'coop',name:'Co-op Membership',initials:'Co',tone:'coop',priced:true},
  {id:'asda',name:'Asda Rewards',initials:'A',tone:'asda'},
  {id:'morrisons',name:'Morrisons More',initials:'M',tone:'morrisons'},
  {id:'lidl',name:'Lidl Plus',initials:'L',tone:'lidl'},
  {id:'waitrose',name:'myWaitrose',initials:'W',tone:'waitrose'},
  {id:'iceland',name:'Iceland Bonus Club',initials:'I',tone:'iceland'},
  {id:'marks',name:'M&S Sparks',initials:'M&S',tone:'marks'}
];
export function allCards(wallet){
  return [...cardCatalogue,...wallet.custom.map(c=>({...c,initials:c.name.slice(0,1).toUpperCase(),tone:'other'}))];
}
export function loadWallet(saved,legacy){
  const custom=Array.isArray(saved?.custom)?saved.custom.filter(c=>typeof c?.id==='string'&&/^extra-[\w-]+$/.test(c.id)&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<=60):[];
  const possible=new Set([...cardCatalogue,...custom].map(c=>c.id));
  const prior=Array.isArray(saved?.selected)?saved.selected:legacy;
  return {custom,selected:[...new Set((Array.isArray(prior)?prior:[]).filter(id=>possible.has(id)))]};
}
export function activeShopCards(wallet){
  return cardCatalogue.filter(card=>card.priced&&wallet.selected.includes(card.id)).map(c=>c.id);
}
export function chooseCard(wallet,id,on){
  if(!allCards(wallet).some(c=>c.id===id))return;
  wallet.selected=wallet.selected.filter(value=>value!==id);
  if(on)wallet.selected.push(id);
}
export function addCard(wallet,value){
  const name=value.trim().replace(/\s+/g,' ');
  if(!name||name.length>60)throw Error('Enter a card name of 1–60 characters.');
  let card=allCards(wallet).find(c=>c.name.toLocaleLowerCase('en-GB')===name.toLocaleLowerCase('en-GB'));
  if(!card){
    card={id:'extra-'+crypto.randomUUID(),name};
    wallet.custom.push(card);
  }
  chooseCard(wallet,card.id,true);
}
