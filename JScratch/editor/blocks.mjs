import {accents} from './theme.mjs';
import {validateExpression,isLiteralField} from './model.mjs';
import {blockTitle,argumentLabel,blockPrefix,infixSymbols,blockSearchText} from './labels.mjs';
import {reporterType,booleanInput,booleanLiteral} from './types.mjs';
import {stringLiteral} from './symbols.mjs';
import {installParameters,definitionParameters,definitionName,parameterNames,parameterReporterModel} from './parameters.mjs';
import {defaultFieldValue,valueFieldClass} from './field-values.mjs';
import {smartFieldClass} from './smart-fields.mjs';
import {styleable,parseStyleObject,styleSource} from './style-fields.mjs';
import {openStylePanel} from './style-panel.mjs';
import {effectBlocks} from './effect-help.mjs';
import {installEffectInputs} from './effect-inputs.mjs';
import {scriptColumns} from './layout.mjs';
const helpIcon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#000" opacity=".28"/><text x="10" y="14" text-anchor="middle" fill="white" font-family="sans-serif" font-size="12" font-weight="bold">?</text></svg>');
const gearIcon=active=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="${active?'#ffd36b':'rgba(0,0,0,.28)'}"/><path fill="${active?'#2a2310':'#fff'}" d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.3 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4L6.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>`);
export function installBlocks(Blockly,catalog,options={}){
    const ValueField=valueFieldClass(Blockly,options.library?smartFieldClass(Blockly,catalog,options.library):Blockly.FieldTextInput,catalog);
    const defs=new Map(),colours=accents;let functions=[];
    const parameters=installParameters(Blockly);
    const type=d=>'js_'+d.name+(d.reporter?'_value':'');
    const hat=d=>!!d.hat||['whenStart','whenBroadcast','whenClone','defineFunction'].includes(d.name);
    Blockly.Blocks.js_expression={init(){this.appendDummyInput().appendField(new ValueField('0'),'VALUE');this.setOutput(true,'Value');this.setStyle("js_value");this.setTooltip('A JavaScript value: text, a number, an array, or an expression. Use Boolean blocks for conditions.');}};
    Blockly.Blocks.js_boolean_expression={init(){this.appendDummyInput('TITLE').appendField(new ValueField('false'),'VALUE');this.setOutput(true,'Boolean');this.setStyle('js_operator');this.setTooltip('A Boolean condition: true / false, or an advanced JavaScript expression.');}};
    Blockly.Blocks.js_boolean_test={init(){this.appendDummyInput('TITLE').appendField('test');this.appendValueInput('VALUE');this.setOutput(true,'Boolean');this.setInputsInline(true);this.setStyle('js_operator');this.setTooltip('Test whether a variable or value is truthy.');},saveExtraState(){return {legacy:!!this.legacyCondition};},loadExtraState(state){this.legacyCondition=!!state.legacy;}};
    Blockly.Blocks.js_code={init(){this.appendDummyInput('TITLE').appendField('JavaScript').appendField(new Blockly.FieldTextInput(''),'CODE');this.setPreviousStatement(true);this.setNextStatement(true);this.setStyle("js_code");this.setTooltip('Preserved JavaScript outside the visual block API.');}};
    const effectStats=[...catalog.find(d=>d.name==='characterStat')?.params[1]?.options??[],'energy'];
    for(const d of catalog){
        defs.set(type(d),d);
        const syncEffectInputs=d.name==='mlApplyEffect'&&options.effectsCatalog
            ?installEffectInputs(Blockly,d,options.effectsCatalog,effectStats):null;
        Blockly.Blocks[type(d)]={init(){
            const title=this.appendDummyInput('TITLE'),prefix=blockPrefix(d);if(prefix)title.appendField(prefix);
            this.setStyle("js_"+(colours[d.category]?d.category:"custom"));
            if(d.reporter)this.setOutput(true,reporterType(d));else if(!hat(d)){this.setPreviousStatement(true);this.setNextStatement(true);}
            if(styleable(d)){
                // ⚙ opens the style & text panel; settings save as one trailing object argument.
                this.styleEntries={};
                const gear=new Blockly.FieldImage(gearIcon(false),20,20,'Style & text',field=>openStylePanel(Blockly,this,field,d,blockTitle(d)));
                this.appendDummyInput('STYLE').appendField(gear,'STYLE_ICON');
            }
            if(options.showHelp&&effectBlocks.has(d.name)){
                const help=new Blockly.FieldImage(helpIcon,19,19,'Effect help',()=>options.showHelp(this));
                this.appendDummyInput('HELP').appendField(help,'HELP_ICON');
            }
            this.updateArguments(d.params.length);
            if(d.container){this.appendStatementInput('BODY').appendField('do');if(d.name==='ifBlock')this.appendStatementInput('ELSE').appendField('else');}
            this.setInputsInline(true);
            this.setTooltip(d.name+'('+d.params.map(p=>p.name).join(', ')+(d.rest?', …':'')+')'+(d.name==='spriteCoordinateMode'?' — world: camera space; canvas: full declared box edges; screen: visible edges, bounded by the declared canvas box. All offsets measure to the sprite center.':''));
        },
        customContextMenu(options){
            if(!d.container&&!infixSymbols[d.name]&&!['not'].includes(d.name)){options.push({text:"Add argument",enabled:true,callback:()=>this.changeArgumentCount(1)});options.push({text:"Remove last argument",enabled:this.argumentCount>0,callback:()=>this.changeArgumentCount(-1)});}
        },
        updateArguments(n){
            this.argumentCount??=0;
            while(this.argumentCount>n)this.removeInput('ARG'+(--this.argumentCount));
            while(this.argumentCount<n){const i=this.argumentCount++;const label=argumentLabel(d,i);const input=this.appendValueInput('ARG'+i);if(booleanInput(d,i))input.setCheck('Boolean');if(label)input.appendField(label,'LABEL'+i);if(this.getInput('BODY'))this.moveInputBefore('ARG'+i,'BODY');else if(this.getInput('EXTRA'))this.moveInputBefore('ARG'+i,'EXTRA');else if(this.getInput('STYLE'))this.moveInputBefore('ARG'+i,'STYLE');else if(this.getInput('HELP'))this.moveInputBefore('ARG'+i,'HELP');}
        },
        setStyleEntries(entries,fire=true){
            const before=JSON.stringify(this.saveExtraState());this.styleEntries={...entries};this.refreshStyleIcon();
            const after=JSON.stringify(this.saveExtraState());
            if(fire&&before!==after&&!this.isInFlyout&&Blockly.Events.isEnabled())Blockly.Events.fire(new (Blockly.Events.get(Blockly.Events.BLOCK_CHANGE))(this,'mutation',null,before,after));
        },
        refreshStyleIcon(){
            const field=this.getField('STYLE_ICON');if(!field)return;const count=Object.keys(this.styleEntries??{}).length;
            field.setValue(gearIcon(count>0));field.setAlt?.(count?`Style & text (${count} set)`:'Style & text');
            field.setTooltip?.(count?'Style & text: '+Object.keys(this.styleEntries).join(', '):'Style & text: outline, shadow, border, colors, add text…');
        },
        syncParameters(initial=null){if(d.name==='defineFunction')parameters.sync(this,initial);},
        syncFunction(fill=true){
            if(d.name==='defineFunction'){this.syncParameters();return;}
            if(d.name!=='callFunction')return;
            const child=this.getInputTargetBlock('ARG0'),name=child?.type==='js_expression'?stringLiteral(child.getFieldValue('VALUE')):null,definition=functions.find(f=>f.name===name)??(!child?this.functionSignature:null);
            if(!definition)return;
            // Keep extra connected arguments visible so signature edits never discard code.
            const count=definition.parameters.length+1;if(fill)this.updateArguments(Math.max(count,this.argumentCount));
            for(let i=1;i<this.argumentCount;i++){
                let field=this.getField('LABEL'+i);if(!field){this.getInput('ARG'+i).appendField('', 'LABEL'+i);field=this.getField('LABEL'+i);}
                field.setValue(definition.parameters[i-1]??'extra '+i);
                if(fill&&i<count&&!this.getInputTargetBlock('ARG'+i))this.getInput('ARG'+i).connection.setShadowState({type:'js_expression',fields:{VALUE:'0'}});
            }
        },
        refreshEffectInputs(){syncEffectInputs?.(this);},
        onchange(event){
            if(event.isUiEvent)return;
            if(['callFunction','defineFunction'].includes(d.name)&&!this.isInFlyout)this.syncFunction();
            this.refreshEffectInputs();
        },
        changeArgumentCount(delta){if(d.container)return;Blockly.Events.setGroup(true);this.updateArguments(Math.max(0,this.argumentCount+delta));Blockly.Events.setGroup(false);},
        saveExtraState(){return {arguments:this.argumentCount,...(d.name==='defineFunction'?{parameters:definitionParameters(this)}:{}),...(Object.keys(this.styleEntries??{}).length?{style:{...this.styleEntries}}:{})};},loadExtraState(state){this.updateArguments(state.arguments??d.params.length);if(styleable(d)){this.styleEntries={...(state.style??{})};this.refreshStyleIcon();}this.functionSignature=state.signature??null;if(d.name==='defineFunction')this.syncParameters(state.parameters??null);else this.syncFunction(false);}};
    }
    function toolboxItem(d){return {kind:'block',type:type(d),inputs:Object.fromEntries(d.params.map((p,i)=>['ARG'+i,{shadow:{type:booleanInput(d,i)?'js_boolean_expression':'js_expression',fields:{VALUE:defaultFieldValue(d,i)}}}]))};}
    function toolbox(search=''){
        const customItems=functions.filter(f=>!search||f.name.toLowerCase().includes(search.toLowerCase())).map(f=>({kind:'block',type:'js_callFunction',extraState:{arguments:f.parameters.length+1,signature:f},inputs:Object.fromEntries([['ARG0',{shadow:{type:'js_expression',fields:{VALUE:JSON.stringify(f.name)}}}],...f.parameters.map((p,i)=>['ARG'+(i+1),{shadow:{type:'js_expression',fields:{VALUE:'0'}}}])])}));
        const matched=catalog.filter(d=>!search||blockSearchText(d).toLowerCase().includes(search.toLowerCase()));
        const booleanItems=[{kind:'block',type:'js_boolean_expression',fields:{VALUE:'true'}},{kind:'block',type:'js_boolean_expression',fields:{VALUE:'false'}},{kind:'block',type:'js_boolean_test',inputs:{VALUE:{shadow:{type:'js_expression',fields:{VALUE:'0'}}}}}];
        const matchedBooleans=booleanItems.filter((_,i)=>['boolean true','boolean false','test boolean condition value'][i].includes(search.toLowerCase()));
        if(search)return {kind:'categoryToolbox',contents:[{kind:'category',name:(matched.length||customItems.length||matchedBooleans.length)?'Results':'No matching blocks',colour:215,contents:[...matchedBooleans,...customItems,...matched.map(toolboxItem)]}]};
        const labels={custom:'My blocks',control:'Events & loops',motion:'Movement',sprite:'Sprites',ui:'UI',operator:'Vars & math',sensing:'Sensing',clone:'Clones',camera:'Camera',lists:'Lists',sound:'Sound',canvas:'Stage',data:'Player data',json:'JSON',media:'Media',solid:'Collision','back-process':'Game',mlgame:'ML Game Specific',combat:'Combat & Animation'};
        return {kind:'categoryToolbox',contents:[...new Set(catalog.map(d=>d.category))].sort((a,b)=>a==='control'?-1:b==='control'?1:a.localeCompare(b)).map(category=>({kind:'category',name:labels[category]??category,colour:colours[category]??215,contents:[...(category==='operator'?booleanItems:[]),...(category==='custom'?customItems:[]),...matched.filter(d=>d.category===category).map(toolboxItem)]})).concat([{kind:'category',name:'JavaScript',colour:220,contents:[{kind:'block',type:'js_expression'},{kind:'block',type:'js_code'}]}])};
    }
    function toBlock(node,workspace,scope=null,expectedBoolean=false){
        if(expectedBoolean&&node.kind==='call'&&reporterType(catalog.find(d=>d.name===node.name&&d.reporter)??{name:node.name})!=='Boolean'){
            const adapter=workspace.newBlock('js_boolean_test'),child=toBlock(node,workspace,scope);adapter.legacyCondition=true;adapter.getInput('VALUE').connection.connect(child.outputConnection);return adapter;
        }
        if(node.kind==='call'&&node.name==='functionValue'&&node.args.length===1&&node.args[0].kind==='expression'&&scope?.names.includes(stringLiteral(node.args[0].text))){
            const b=workspace.newBlock('js_parameter');b.setFieldValue(stringLiteral(node.args[0].text),'NAME');b.parameterOwner=scope.name;return b;
        }
        if(node.kind!=='call'){
            const b=workspace.newBlock(node.kind==='code'?'js_code':expectedBoolean||booleanLiteral(node.text)?'js_boolean_expression':'js_expression');b.setFieldValue(node.text,node.kind==='code'?'CODE':'VALUE');if(node.comments)b.setCommentText(node.comments);return b;
        }
        const d=catalog.find(d=>d.name===node.name&&d.reporter===node.reporter);if(!d)throw new Error('Unknown block '+node.name);
        if(d.name==='defineFunction')scope={name:stringLiteral(node.args[0]?.text??''),names:parameterNames(node.args[1]?.text??'')??[]};
        let args=node.args,style=null;
        if(styleable(d)&&args.length===d.params.length+1&&args.at(-1).kind==='expression'&&(style=parseStyleObject(args.at(-1).text)))args=args.slice(0,-1);
        const b=workspace.newBlock(type(d));b.updateArguments(args.length);b.data=JSON.stringify({hasElse:!!node.hasElse});
        if(style)b.setStyleEntries(style,false);
        args.forEach((arg,i)=>{const child=toBlock(arg,workspace,scope,booleanInput(d,i));b.getInput('ARG'+i).connection.connect(child.outputConnection);if(workspace.rendered&&arg.kind==='expression'&&isLiteralField(arg.text))child.setShadow(true);});b.syncFunction(false);b.refreshEffectInputs();
        for(const [name,nodes] of [['BODY',node.body],['ELSE',node.elseBody]])if(nodes.length){
            let connection=b.getInput(name).connection;
            for(const node of nodes){const child=toBlock(node,workspace,scope);connection.connect(child.previousConnection);connection=child.nextConnection;}
        }
        if(node.comments)b.setCommentText(node.comments);return b;
    }
    function fromBlock(b){
        const comments=b.getCommentText()||'';
        if(['js_expression','js_boolean_expression'].includes(b.type)){const text=b.getFieldValue('VALUE');validateExpression(text);return {kind:'expression',text};}
        if(b.type==='js_boolean_test'){const child=b.getInputTargetBlock('VALUE');if(!child)throw new Error('Fill the test value.');const value=fromBlock(child),parent=b.getParent(),input=parent?.inputList.find(i=>i.connection?.targetBlock()===b);if(b.legacyCondition&&input?.connection?.getCheck()?.includes('Boolean'))return value;const negate=arg=>({kind:'call',name:'not',reporter:true,container:false,args:[arg],body:[],elseBody:[],comments:''});return negate(negate(value));}
        if(b.type==='js_parameter'){
            let definition=b.getParent();while(definition&&definition.type!=='js_defineFunction')definition=definition.getParent();
            const name=b.getFieldValue('NAME');if(!definition||definitionName(definition)!==b.parameterOwner||!definitionParameters(definition)?.includes(name))throw new Error('Parameter '+name+' belongs inside custom block '+b.parameterOwner+'.');
            return parameterReporterModel(name);
        }
        if(b.type==='js_code')return {kind:'code',text:b.getFieldValue('CODE'),comments};
        const d=defs.get(b.type);if(!d)throw new Error('Unknown editor block '+b.type);
        const args=[];
        for(let i=0;i<b.argumentCount;i++){
            const child=b.getInputTargetBlock('ARG'+i);if(!child)throw new Error(`${d.name}: fill ${d.params[i]?.name??'argument '+(i+1)}`);args.push(fromBlock(child));
        }
        if(styleable(d)&&Object.keys(b.styleEntries??{}).length){
            // Fill any missing fixed arguments so the style object stays in its own trailing position.
            for(let i=args.length;i<d.params.length;i++)args.push({kind:'expression',text:defaultFieldValue(d,i)});
            if(args.length===d.params.length)args.push({kind:'expression',text:styleSource(b.styleEntries)});
        }
        function body(name){const result=[];for(let child=b.getInputTargetBlock(name);child;child=child.getNextBlock())if(child.isEnabled())result.push(fromBlock(child));return result;}
        return {kind:'call',name:d.name,reporter:d.reporter,container:d.container,hasElse:JSON.parse(b.data||'{}').hasElse??false,args,body:d.container?body('BODY'):[],elseBody:d.name==='ifBlock'?body('ELSE'):[],comments};
    }
    function load(model,workspace){
        workspace.clear();let previous=null,index=0;
        for(const node of model.blocks){
            const b=toBlock(node,workspace);
            if(previous?.nextConnection&&b.previousConnection){previous.nextConnection.connect(b.previousConnection);}else {
                b.data=JSON.stringify({...JSON.parse(b.data||'{}'),order:index++});
            }
            previous=b;
        }
        for(const b of workspace.getAllBlocks(false))b.initSvg?.();
        let eventIndex=0;
        const tops=workspace.getTopBlocks(false),hasStart=tops.some(b=>b.type==='js_whenStart');
        for(const b of tops){
            if(['js_whenBroadcast','js_whenClone'].includes(b.type)){b.moveBy(hasStart?680:40,40+eventIndex++*90);}
            else b.moveBy(40,40);
            b.render?.();
        }
    }
    function expandAll(workspace){for(const b of workspace.getAllBlocks(false)){if(workspace.rendered&&['js_expression','js_boolean_expression'].includes(b.type)&&b.getParent()&&isLiteralField(b.getFieldValue('VALUE')))b.setShadow(true);if(b.isCollapsed())b.setCollapsed(false);if(defs.has(b.type)){b.setInputsInline(true);b.syncFunction?.(false);b.refreshEffectInputs?.();}}}
    function arrange(workspace){
        const tops=workspace.getTopBlocks(false).sort((a,b)=>(JSON.parse(a.data||'{}').order??0)-(JSON.parse(b.data||'{}').order??0));
        const columns=scriptColumns(tops),groups=new Map();
        if(!columns.some(Boolean))tops.sort((a,b)=>Number(b.type==='js_whenStart')-Number(a.type==='js_whenStart'));
        tops.forEach((block,index)=>{
            const column=columns[index]??block;
            if(!groups.has(column))groups.set(column,[]);
            groups.get(column).push(block);
        });
        let x=48;
        for(const group of groups.values()){
            let y=48,width=0;
            for(const b of group){
                const p=b.getRelativeToSurfaceXY(),size=b.getHeightWidth?.()??{width:600,height:100};
                b.moveBy(x-p.x,y-p.y);
                y+=size.height+48;
                width=Math.max(width,size.width);
            }
            x+=width+96;
        }
    }
    function read(workspace,footer=''){
        const blocks=[];
        for(const top of workspace.getTopBlocks(true).sort((a,b)=>(JSON.parse(a.data||'{}').order??Infinity)-(JSON.parse(b.data||'{}').order??Infinity)))for(let b=top;b;b=b.getNextBlock())if(b.isEnabled()){
            if(b.outputConnection)throw new Error('Connect loose value blocks to a command, or delete them before saving.');
            blocks.push(fromBlock(b));
        }
        return {blocks,footer};
    }
    return {toolbox,load,read,fromBlock,arrange,expandAll,setFunctions(list){functions=list;}};
}
