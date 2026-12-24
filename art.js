// Original cartoon picture cards, drawn as SVG and mixed at random.
const INK='#222';
const P=(d,f,w=4)=>`<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const E=(x,y,rx,ry,f,w=4)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" stroke="${INK}" stroke-width="${w}"/>`;
const C=(x,y,r,f,w)=>E(x,y,r,r,f,w);
const DOT=(x,y,r,f=INK)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;

// top: y of the head; face: centre of the eyes; base: lowest point
const SUBJECTS={
  pig:{top:80,face:125,base:207,draw:()=>P('M55 105 L52 65 L88 88Z','#f48fb1')+P('M145 105 L148 65 L112 88Z','#f48fb1')+P('M75 185v22h18v-18M125 185v22h-18v-18','#f48fb1')+C(100,140,60,'#f8bbd0')+E(100,156,23,17,'#f48fb1')+DOT(92,156,4)+DOT(108,156,4)},
  shark:{top:70,face:118,base:208,draw:()=>P('M140 120 L188 100 L160 150Z','#78909c')+P('M55 208 C40 120 70 75 105 70 C145 80 165 130 150 208Z','#90a4ae')+P('M120 82 L150 55 L145 105Z','#78909c')+P('M68 150 Q100 185 138 150Z','#b71c1c')+P('M68 150l9 12 8-12 9 14 8-14 9 14 8-14 9 12 10-12','#fff',2)},
  cactus:{top:65,face:115,base:208,draw:()=>P('M68 150H52Q38 150 38 132V105q11-14 22 0v22h8M132 165h18q14 0 14-18v-32q-11-14-22 0v28h-10','#43a047')+P('M68 208V95q0-30 32-30t32 30v113Z','#66bb6a')+P('M80 165l-6-5M118 180l7-4M90 195l-5-6M115 155l6-6','none',3)+C(122,70,9,'#ec407a')},
  pear:{top:72,face:140,base:208,draw:()=>P('M100 76q-4-22 12-32','none',6)+E(125,55,20,9,'#43a047')+P('M100 72C70 72 76 112 60 140C30 190 65 208 100 208s70-18 40-68C124 112 130 72 100 72Z','#cddc39')+DOT(65,175,3,'#827717')+DOT(135,185,3,'#827717')},
  bee:{top:92,face:128,base:196,draw:()=>E(68,92,26,36,'#e1f5fe')+E(132,92,26,36,'#e1f5fe')+P('M160 148l24 8-24 10Z',INK)+E(100,148,64,50,'#fdd835')+P('M62 108q-12 40 0 80M140 109q12 40 0 79','none',13)+P('M82 100l-12-28M118 100l12-28','none')+DOT(70,72,6)+DOT(130,72,6)},
  frog:{top:88,face:105,base:204,draw:()=>E(55,190,30,14,'#388e3c')+E(145,190,30,14,'#388e3c')+E(100,152,62,52,'#66bb6a')+C(74,103,22,'#66bb6a')+C(126,103,22,'#66bb6a')+P('M68 148q32 30 64 0','none')+E(100,183,32,15,'#c5e1a5',3)},
  octopus:{top:68,face:122,base:208,draw:()=>[40,70,100,130,160].map(x=>P(`M100 150Q${x} 175 ${x} 200q4 12 16 4`,'none',20)+`<path d="M100 150Q${x} 175 ${x} 200q4 12 16 4" fill="none" stroke="#ab47bc" stroke-width="13" stroke-linecap="round"/>`).join('')+E(100,120,52,54,'#ab47bc')+P('M88 148q12 10 24 0','none')},
  cat:{top:78,face:122,base:208,draw:()=>P('M142 190q45 0 30-55','none',12)+E(100,180,40,28,'#ffa726')+P('M52 115 L55 60 L90 85Z','#ffa726')+P('M148 115 L145 60 L110 85Z','#ffa726')+C(100,128,52,'#ffb74d')+P('M94 144h12l-6 7Z','#e91e63',2)+P('M80 152l-42-4M80 160l-40 9M120 152l42-4M120 160l40 9','none',2)},
  banana:{top:62,face:118,base:208,draw:()=>P('M95 62h18l-2 16C160 125 150 195 82 208q-18-4-10-18C112 170 115 125 92 78Z','#ffee58')+P('M95 62h18l-2 14H97Z','#6d4c41')},
  penguin:{top:68,face:110,base:208,draw:()=>E(78,203,20,9,'#fb8c00')+E(122,203,20,9,'#fb8c00')+P('M58 125L30 170l32-8M142 125l28 45-32-8','#37474f')+E(100,135,48,68,'#37474f')+E(100,150,33,48,'#fff',0)+P('M88 127h24l-12 16Z','#fb8c00',3)},
  carrot:{top:88,face:122,base:208,draw:()=>P('M100 92Q60 40 70 80M100 92Q95 30 112 55M100 92q45-48 34-10','#43a047',5)+P('M62 100q38-22 76 0Q125 165 100 208Q75 165 62 100Z','#fb8c00')+P('M70 135h18M130 122h-16M86 175h14','none',3)},
  donut:{top:75,face:108,base:208,draw:()=>C(100,142,66,'#d7a86e')+P('M40 135q5-58 60-58t60 58q-12 20-24 2q-10 22-28 6q-12 20-28 2q-16 20-22-4q-12 10-18-6Z','#f06292',3)+C(100,154,18,'#fff8e1')+P('M62 100l8 6M138 98l-7 7M55 125l10-2M142 122l8 4M100 86v9','none',4)},
  whale:{top:88,face:128,base:196,draw:()=>P('M160 140q35-5 22-40q-10 16-22 8q-5 20-18 14Z','#1e88e5')+E(97,145,70,51,'#42a5f5')+P('M40 172q55 35 112 0','#bbdefb')+P('M58 155q22 16 44 0','none')+P('M95 93V68M95 70q-22-20-28 2M95 70q22-20 28 2','none',5)},
  mushroom:{top:68,face:165,base:208,draw:()=>P('M70 130h60l8 68q-38 20-76 0Z','#fff3e0')+P('M32 138Q35 68 100 68t68 70q-68 20-136 0Z','#e53935')+C(68,108,11,'#fff',0)+C(115,90,9,'#fff',0)+C(140,120,10,'#fff',0)},
  robot:{top:80,face:122,base:208,draw:()=>P('M100 82V60','none',5)+C(100,57,8,'#e53935')+P('M78 185v23h-14M122 185v23h14','none',9)+P('M45 82h110v82H45Z','#b0bec5')+P('M65 164h70v26H65Z','#78909c')+P('M75 143h50v12H75Z','#fff',3)+DOT(85,177,5,'#fdd835')+DOT(115,177,5,'#e53935')},
  apple:{top:85,face:135,base:208,draw:()=>P('M100 95q0-20 12-32','none',6)+E(130,70,20,10,'#43a047')+P('M100 96C50 65 25 130 52 180q22 40 48 22q26 18 48-22C175 130 150 65 100 96Z','#e53935')+E(63,125,6,12,'#ef9a9a',0)},
  goldfish:{top:85,face:128,base:196,draw:()=>P('M145 145l45-40v80Z','#ff7043')+P('M75 105q25-40 55-5','#ff7043')+E(96,145,62,50,'#ffa040')+P('M62 160q14 12 28 0','none')+C(36,95,6,'#e1f5fe',3)+C(30,72,9,'#e1f5fe',3)},
  snowman:{top:62,face:100,base:208,draw:()=>C(100,170,38,'#fff')+C(100,103,42,'#fff')+P('M96 115l38 8-38 6Z','#fb8c00',3)+DOT(100,155,5)+DOT(100,175,5)+P('M64 160L32 135M136 160l32-25','none')},
  ghost:{top:68,face:115,base:208,draw:()=>P('M48 208V125q0-57 52-57t52 57v83l-18-14-17 14-17-14-17 14-17-14Z','#f5f5f5')+E(100,150,10,14,'#333')},
  dog:{top:78,face:122,base:208,draw:()=>E(100,182,40,26,'#bc8f6f')+C(100,130,52,'#d7b08c')+E(50,130,17,40,'#8d5a3b')+E(150,130,17,40,'#8d5a3b')+E(100,148,12,9,INK)+P('M92 165q8 22 16 0Z','#f06292',3)},
  pineapple:{top:80,face:130,base:208,draw:()=>P('M75 90L55 45l30 22 15-45 15 45 30-22-20 45Z','#43a047')+E(100,148,48,60,'#ffca28')+P('M65 110l70 78M135 110l-70 78','none',2)},
  rocket:{top:55,face:115,base:208,draw:()=>P('M80 185q20 45 40 0Z','#fb8c00')+P('M65 140L35 190h35ZM135 140l30 50h-35Z','#e53935')+P('M100 45C55 90 62 150 72 185h56c10-35 17-95-28-140Z','#eceff1')+C(100,155,13,'#4fc3f7')}
};
const eyes=y=>[82,118].map(x=>C(x,y,13,'#fff',3)+DOT(x+3,y+2,6)).join('');
const at=(y,s)=>`<g transform="translate(0 ${y})">${s}</g>`;
const EXTRAS={
  'a party hat':s=>at(s.top,P('M74 10L100-52l26 62Z','#7e57c2')+P('M86-18l28 2M80-2l40 3','none',5)+C(100,-52,9,'#fdd835')),
  'a top hat':s=>at(s.top,P('M74 8v-55h52V8Z','#263238')+P('M74-10h52','#e53935',9)+E(100,10,44,8,'#263238')),
  'a crown':s=>at(s.top,P('M68 12l-4-45 20 20 16-30 16 30 20-20-4 45Z','#ffca28')+DOT(100,-3,6,'#e53935')),
  'sunglasses':s=>at(s.face,P('M63-12h32q2 30-16 30t-16-30ZM105-12h32q2 30-16 30t-16-30Z','#212121')+P('M95-7h10M63-8L45-14M137-8l18-6','none')),
  'a mustache':s=>at(s.face+26,P('M100 0q-12-14-27-2q-10 9-22-3q4 25 27 22q14-1 22-9q8 8 22 9q23 3 27-22q-12 12-22 3q-15-12-27 2Z','#4e342e',3)),
  'a bucket':s=>at(s.base,P('M42-48h116l-14 72H56Z','#29b6f6')+P('M38-55h124v12H38Z','#0288d1')),
  'a skateboard':s=>at(s.base,P('M30 2q10 14 28 14h84q18 0 28-14','#e53935',6)+C(62,28,10,'#fdd835')+C(138,28,10,'#fdd835')),
  'a balloon':s=>P('M172 76q-18 40-30 84','none',3)+E(170,45,23,30,'#e53935')+E(162,34,5,9,'#ef9a9a',0),
  'an umbrella':s=>at(s.top-12,'<g transform="translate(-8)">'+P('M138 5l8 85q2 14-12 10','none',6)+P('M62 8q10-55 76-50q58 6 68 45q-18-12-36-2q-18-14-36-3q-18-12-36 0q-18-10-36 10Z','#26a69a')+'</g>'),
  'a pirate hat':s=>at(s.top,P('M48 12q8-30 28-32q24-34 48 0q20 2 28 32q-52-14-104 0Z','#263238')+C(100,-16,9,'#fff',2)+P('M88-4l24 8M112-4l-24 8','none',3)),
  'an eye patch':s=>at(s.face,P('M55-24L150 12','none',3)+C(118,0,15,'#212121')),
  'a scarf':s=>at(s.base-35,P('M55-8q45 18 90 0v18q-45 18-90 0ZM120 12l18 32-18 4-12-32Z','#e53935')),
  'a bow tie':s=>at(s.base-25,P('M100 0L65-16v34ZM100 0l35-16v34Z','#d81b60')+C(100,0,9,'#ad1457'))
};

// where each extra sits; a card never wears two from the same spot
const SPOTS=[['a party hat','a top hat','a crown','a pirate hat'],['sunglasses','a mustache','an eye patch'],
  ['a bow tie','a scarf','a bucket','a skateboard'],['a balloon','an umbrella']];

// small things lying around the scene, each drawn around 0,0
const PROPS={
  star:P('M0-20l6 13 14 2-10 10 3 15-13-8-13 8 3-15-10-10 14-2Z','#ffca28',3),
  ball:C(0,0,17,'#fff',3)+P('M0-8l8 6-3 9h-10l-3-9Z',INK,2),
  cheese:P('M-22 14V-2l40-14 4 30Z','#ffd54f',3)+DOT(-6,5,4,'#f9a825')+DOT(10,2,3,'#f9a825'),
  key:C(-12,0,10,'none',5)+P('M-2 0h24M14 0v10M22 0v8','none',5),
  book:P('M-20-15h38v30h-38Z','#5c6bc0',3)+P('M-12-15v30M-4-6h15','none',3),
  cup:P('M-14-14h26l-4 30h-18Z','#ef5350',3)+P('M11-8q14 4-2 14','none',3),
  flower:[0,72,144,216,288].map(a=>`<g transform="rotate(${a})">${E(0,-12,7,10,'#f06292',2)}</g>`).join('')+C(0,0,7,'#ffeb3b',2),
  cloud:P('M-24 10q-10-20 12-20q6-18 22-4q22-4 16 24Z','#fff',3),
  moon:P('M6-20q-34 8-20 30q14 18 36 6q-30 2-16-36Z','#fff176',3),
  fish:P('M-18 0q18-20 34 0q-16 20-34 0ZM16 0l12-11v22Z','#4dd0e1',3)+DOT(-7,-3,3),
  gift:P('M-16-10h32v26h-32Z','#66bb6a',3)+P('M0-10v26M0-10q-18-18-14 0M0-10q18-18 14 0','none',3),
  heart:P('M0 16C-34-6-14-28 0-9C14-28 34-6 0 16Z','#e53935',3)
};
const SKIES=['#fff3b0','#cdeffd','#ffd9c0','#d9f7be','#eadcff','#ffd6e7','#b2ebf2','#ffe0b2'];
const PATTERNS=[
  '', // plain
  Array.from({length:30},(_,i)=>DOT(-10+(i%5)*55+(i/5&1)*20,20+Math.floor(i/5)*45,6,'#ffffff90')).join(''),
  Array.from({length:8},(_,i)=>`<path d="M${-280+i*70} 260l260-260h30l-260 260Z" fill="#ffffff70"/>`).join(''),
  '<path d="M-30 205q70-25 130 0t130-5v60h-260Z" fill="#8bc34a"/>',
  '<path d="M-30 215q33-18 65 0t65 0t65 0t65 0v45h-260Z" fill="#4fc3f7"/>',
  Array.from({length:12},(_,i)=>`<path d="M100 130L${100+300*Math.cos(i*Math.PI/6)} ${130+300*Math.sin(i*Math.PI/6)}L${100+300*Math.cos(i*Math.PI/6+.26)} ${130+300*Math.sin(i*Math.PI/6+.26)}Z" fill="#ffffff60"/>`).join('')
];
const SPOTS_FOR_PROPS=[[-5,35],[205,120],[-5,130],[205,230],[-5,230]];

const any=a=>a[Math.random()*a.length|0];
const some=(a,n)=>{const c=[...a];return Array.from({length:n},()=>c.splice(Math.random()*c.length|0,1)[0])};
// A card is a short string, so every phone draws exactly the same picture.
function randomCard(taken=[]){
  const used=taken.map(c=>c.split('|')[0]);
  const subject=any(Object.keys(SUBJECTS).filter(s=>!used.includes(s)));
  const extras=some(SPOTS,any([1,2,2])).map(any);
  const props=some(Object.keys(PROPS),any([1,2,3]));
  const spots=some([0,1,2,3,4],props.length);
  return [subject,extras.join(','),props.map((p,i)=>p+':'+spots[i]).join(','),Math.random()*SKIES.length|0,Math.random()*PATTERNS.length|0].join('|');
}
function art(id){
  const [name,extras,props,sky,pattern]=id.split('|'),s=SUBJECTS[name];
  const worn=extras.split(','),things=props.split(',').map(p=>p.split(':'));
  return `<svg viewBox="-30 0 260 260" role="img" aria-label="${name} with ${worn.concat(things.map(t=>t[0])).join(', ')}">`+
    `<rect x="-30" width="260" height="260" fill="${SKIES[sky]}"/>${PATTERNS[pattern]}`+
    things.map(([p,i])=>`<g transform="translate(${SPOTS_FOR_PROPS[i]})">${PROPS[p]}</g>`).join('')+
    `<g transform="translate(0 8)">${s.draw()+eyes(s.face)+worn.map(x=>EXTRAS[x](s)).join('')}</g></svg>`;
}
