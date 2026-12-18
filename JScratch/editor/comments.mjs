export function installCommentDialog(Blockly,dialog){
    const {CommentIcon}=Blockly.icons;
    const editor=dialog.querySelector('textarea');
    const save=dialog.querySelector('[value="save"]');
    const cancel=dialog.querySelector('[value="cancel"]');
    let activeIcon=null;

    dialog.addEventListener('submit',event=>{
        if(event.submitter===save&&activeIcon?.getSourceBlock().isEditable()){
            activeIcon.getSourceBlock().setCommentText(editor.value);
        }
    });
    dialog.addEventListener('close',()=>{if(!dialog.open)activeIcon=null;});

    class DialogCommentIcon extends CommentIcon{
        async setBubbleVisible(visible){
            if(!visible){
                if(activeIcon===this)dialog.close();
                return;
            }
            const block=this.getSourceBlock();
            if(dialog.open||!block.rendered||block.isInFlyout||block.isInsertionMarker())return;
            activeIcon=this;
            editor.value=this.getText();
            this.updateEditable();
            dialog.showModal();
        }
        updateEditable(){
            if(activeIcon!==this)return;
            editor.readOnly=!this.getSourceBlock().isEditable();
            save.hidden=editor.readOnly;
            cancel.textContent=editor.readOnly?'Close':'Cancel';
        }
        loadState(state){super.loadState({...state,pinned:false});}
        dispose(){
            if(activeIcon===this){activeIcon=null;dialog.close();}
            super.dispose();
        }
    }

    Blockly.registry.register(Blockly.registry.Type.ICON,CommentIcon.TYPE.toString(),DialogCommentIcon,true);
}
