'use strict';

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function treeView(){
  const operations=[],frames=[],observers=[],rects=new Map([
    ['A root',{left:110,right:150,top:20,width:40,height:40}],
    ['First child',{left:310,right:350,top:20,width:40,height:40}],
    ['Second child',{left:310,right:350,top:80,width:40,height:40}],
    ['Grandchild',{left:510,right:550,top:20,width:40,height:40}],
    ['B root',{left:110,right:150,top:180,width:40,height:40}],
    ['Other child',{left:310,right:350,top:180,width:40,height:40}]
  ]);
  let document;
  class Node{
    constructor(tag,className='',text=''){this.tag=tag;this.className=className;this.text=String(text);this.children=[];this.attributes={};this.events={};}
    get isConnected(){return this===document||!!this.parentNode?.isConnected;}
    append(...nodes){if(this.tag==='svg')operations.push('write:append:'+nodes.length);for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node);}}
    replaceChildren(...nodes){if(this.tag==='svg')operations.push('write:replace:'+nodes.length);for(const node of this.children)node.parentNode=null;this.children=[];for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node);}}
    remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}
    setAttribute(key,value){if(this.tag==='svg')operations.push('write:'+key);this.attributes[key]=String(value);}
    getAttribute(key){return this.attributes[key]??null;}
    addEventListener(type,callback){this.events[type]=callback;}
    get textContent(){return this.text+this.children.map(node=>node.textContent).join('');}
    all(tag){return this.children.flatMap(node=>[...(node.tag===tag?[node]:[]),...node.all(tag)]);}
    byClass(name){return this.children.flatMap(node=>[...(node.className.split(/\s+/).includes(name)?[node]:[]),...node.byClass(name)]);}
    get clientWidth(){operations.push('read:width');return this.width??700;}
    get clientHeight(){operations.push('read:height');return this.height??300;}
    getBoundingClientRect(){
      const name=this.className==='skill-tree-canvas'?'canvas':this.children[0].textContent;operations.push('read:rect:'+name);
      for(let node=this;node;node=node.parentNode)if(node.hidden)return {left:0,right:0,top:0,width:0,height:0};
      return name==='canvas'?{left:10,top:10,width:this.width??700,height:this.height??300}:rects.get(name);
    }
  }
  document=new Node('document');document.createElementNS=(_,tag)=>new Node(tag);
  class ResizeObserver{constructor(callback){this.callback=callback;observers.push(this);}observe(target){this.target=target;}disconnect(){this.disconnected=true;}}
  const context=vm.createContext({document,ResizeObserver,requestAnimationFrame:callback=>frames.push(callback)});
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../web/class-skill-tree.js'),'utf8'),context,{filename:'class-skill-tree.js'});
  const nodes=[['A root',null],['First child',0],['Second child',0],['Grandchild',1],['B root',null],['Other child',4]].map(([name,parent])=>({name,parent,rules:name+' - Complete skill rules.'}));
  const before=JSON.stringify(nodes),root=context.ClassSkillTree.render({nodes},{el:(tag,classes,text)=>new Node(tag,classes,text),prose:text=>new Node('p','',text)});document.append(root);
  const canvas=root.byClass('skill-tree-canvas')[0],svg=root.all('svg')[0];
  const flush=()=>{operations.length=0;while(frames.length)frames.shift()();};
  return {root,canvas,svg,frames,observers,operations,rects,flush,nodes,before};
}

test('skill-tree connectors read each card once before publishing their complete geometry',()=>{
  const h=treeView();h.flush();
  const firstWrite=h.operations.findIndex(operation=>operation.startsWith('write:')),lastRead=h.operations.findLastIndex(operation=>operation.startsWith('read:'));
  assert.ok(firstWrite>lastRead,'all card and canvas measurements precede SVG mutations: '+h.operations.join(', '));
  const reads=h.operations.filter(operation=>operation.startsWith('read:rect:')&&operation!=='read:rect:canvas');
  assert.equal(reads.length,6,'shared parents must not trigger repeated layout reads');assert.equal(new Set(reads).size,6);
  assert.deepEqual(h.operations.filter(operation=>/^write:(?:append|replace):/.test(operation)),['write:replace:4']);
  assert.equal(h.svg.getAttribute('width'),'700');assert.equal(h.svg.getAttribute('height'),'300');
  assert.deepEqual(h.svg.children.map(node=>node.getAttribute('d')),['M 140 30 H 220 V 30 H 300','M 140 30 H 220 V 90 H 300','M 340 30 H 420 V 30 H 500','M 140 190 H 220 V 190 H 300']);
  assert.equal(JSON.stringify(h.nodes),h.before);
});

test('skill-tree branch toggles and resize redraws retain hidden rules and current coordinates',()=>{
  const h=treeView();h.flush();h.root.byClass('skill-tree-branches')[0].all('button').find(button=>button.textContent==='A root').events.click();
  h.root.events.toggle();h.observers[0].callback();assert.equal(h.frames.length,1,'toggle and resize share one pending animation frame');h.flush();
  assert.equal(h.svg.children.length,3);assert.equal(h.root.byClass('skill-tree-roots')[0].children[1].hidden,true);assert.match(h.root.textContent,/Other child.*Complete skill rules/);
  h.canvas.height=200;h.rects.get('Second child').top=120;h.observers[0].callback();h.flush();
  assert.equal(h.svg.getAttribute('height'),'200');assert.equal(h.svg.children[1].getAttribute('d'),'M 140 30 H 220 V 130 H 300');
  h.root.byClass('skill-tree-branches')[0].all('button').find(button=>button.textContent==='All branches').events.click();h.flush();assert.equal(h.svg.children.length,4);
});

test('skill-tree scheduled draws skip zero-width and detached trees',()=>{
  const h=treeView();h.flush();const paths=h.svg.children.slice();h.canvas.width=0;h.observers[0].callback();h.flush();
  assert.deepEqual(h.svg.children,paths);assert.ok(h.operations.every(operation=>!operation.startsWith('write:')));
  h.root.remove();h.canvas.width=700;h.observers[0].callback();h.flush();assert.equal(h.observers[0].disconnected,true);assert.deepEqual(h.operations,[]);assert.deepEqual(h.svg.children,paths);
});
