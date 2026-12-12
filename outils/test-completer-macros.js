/* Cas de test de « Compléter mes macros » (v311) : à coller comme EVAL dans un script de capture sur #suivi-nutrition (élève). Renvoie, pour chaque cas, les grammes proposés, le résultat et les messages. */
new Promise(r=>setTimeout(()=>{var c=jaCible(),out=[JSON.stringify(c)];
function L(rep,nom,q,p,g,l){return {id:Math.random(),repas:rep,nom:nom,qte:q,p:p*q/100,g:g*q/100,l:l*q/100,kcal:(p*4+g*4+l*9)*q/100}}
var base=[L('Repas 1','Avoine',100,13,58,7),L('Repas 1','Whey',30,80,6,5),L('Repas 2','Riz',100,7,78,1),L('Repas 2','Poulet',150,23,0,1.5),L('Repas 3','Pâtes',100,12,72,1.5),L('Repas 3','Steak 5%',150,21,0,5)];
var cas={
 'cas 1 riz poulet huile':base.concat([L('Repas 4','Riz basmati',80,7,78,1),L('Repas 4','Blanc de poulet',120,23,0,1.5),L('Repas 4','Huile d olive',5,0,0,100)]),
 'cas 2 lipides depasses':base.concat([L('Repas 2','Beurre de cacahuete',80,25,15,50),L('Repas 4','Riz',80,7,78,1),L('Repas 4','Poulet',120,23,0,1.5)]),
 'cas 3 un seul aliment':base.concat([L('Repas 4','Riz',80,7,78,1)]),
 'cas 4 deja atteint':[L('Repas 1','Tout',100,c.p,c.g,c.l)]};
for(var k in cas){JA.lignes=cas[k];var n=JA.lignes[JA.lignes.length-1].repas,x=jmCalc(n);out.push(k+' => '+x.L.filter(y=>x.q[y.id]!=null).map(y=>y.nom+' '+y.qte+'→'+x.q[y.id]).join(', ')+' | P'+Math.round(x.nt.p)+' G'+Math.round(x.nt.g)+' L'+Math.round(x.nt.l)+' | '+x.msg.join(' / '))}
r(out.join('\n'))},1000))
