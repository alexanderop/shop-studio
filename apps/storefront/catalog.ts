export const products = [
 {id:1,name:'Helles Lager',brand:'Alpine',volume:'500 ml',price:2.49,category:'Beer',age:'16+',origin:'Germany',color:'#f9ba37',ink:'#193f32',bg:'#faf2df',shape:'can',label:'Alpine',sub:'HELLES LAGER'},
 {id:2,name:'Blood Orange Soda',brand:'Luma',volume:'330 ml',price:1.89,category:'Soft drinks',age:'',origin:'Italy',color:'#fa663b',ink:'#fff1d2',bg:'#ffebe2',shape:'slim',label:'Luma',sub:'BLOOD ORANGE'},
 {id:3,name:'Sauvignon Blanc',brand:'Domaine Vert',volume:'750 ml',price:10.99,old:13.99,category:'Wine',age:'18+',origin:'France',color:'#54683b',ink:'#224c39',bg:'#eff2e3',shape:'wine',label:'VERT',sub:'SAUVIGNON BLANC'},
 {id:4,name:'Sparkling Water',brand:'Fonte',volume:'500 ml',price:1.29,category:'Water',age:'',origin:'Italy',color:'#a7dcee',ink:'#164985',bg:'#e7f3f8',shape:'slim',label:'fonte',sub:'SPARKLING'},
 {id:5,name:'Pale Ale 0.0%',brand:'Alpine',volume:'330 ml',price:2.29,category:'Beer',age:'',origin:'Germany',color:'#f3ede1',ink:'#24639a',bg:'#f3f0e9',shape:'can',label:'Alpine',sub:'ALCOHOL FREE'},
 {id:6,name:'Pink Grapefruit',brand:'Luma',volume:'330 ml',price:1.99,category:'Soft drinks',age:'',origin:'Italy',color:'#ffa9b4',ink:'#9d2646',bg:'#ffedef',shape:'slim',label:'Luma',sub:'PINK GRAPEFRUIT'},
 {id:7,name:'Pinot Noir',brand:'Domaine Vert',volume:'750 ml',price:14.99,category:'Wine',age:'18+',origin:'France',color:'#38202b',ink:'#772343',bg:'#f6ece8',shape:'wine',label:'VERT',sub:'PINOT NOIR'},
 {id:8,name:'Lime Sparkling',brand:'Fonte',volume:'500 ml',price:1.49,category:'Water',age:'',origin:'Italy',color:'#c5dd83',ink:'#205332',bg:'#eff5dc',shape:'slim',label:'fonte',sub:'LIME'}
]
export type Product = typeof products[number]
