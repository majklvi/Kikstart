; Alternating files. Never truncate the currently active generation.
slot_name db 'KIKREC.'
slot_letter db 'A',0
active_slot db 'B'
save_error db 0
record_winner db 0
page_index db 0
profile:
    db 'KKR1'
generation dd 0
player1 db 'PLAYER 1 ',0
player2 db 'PLAYER 2 ',0
records:
%rep 24
    dw 5000
    db 'SOUT-----',0
%endrep
signature dw 0
; Freeze size before any other data.
profile_size equ $-profile
candidate times profile_size+1 db 0

; CRC-16/IBM with an initial value of FFFFh, over header and payload.
checksum:
    mov cx,profile_size-2
checksum_block:
    mov dx,0ffffh
.byte:
    lodsb
    xor dl,al
    mov ah,8
.bit:
    shr dx,1
    jnc .next
    xor dx,0a001h
.next:
    dec ah
    jnz .bit
    loop .byte
    ret

load_profile:
    mov byte [slot_letter],'A'
    call .try
    mov byte [slot_letter],'B'
.try:
    mov dx,slot_name
    mov ax,3d00h
    int 21h
    jc .out
    mov bx,ax
    mov dx,candidate
    mov cx,profile_size+1
    mov ah,3fh
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop ax
    popf
    jc .invalid
    cmp ax,profile_size
    jne .invalid
    mov si,candidate
    call checksum
    cmp dx,[si]
    jne .invalid
    compare32 candidate,'KKR1'
    jne .invalid
    ; Check every name, terminator and time before display.
    mov si,candidate+8
    mov cx,26
.entry:
    cmp cx,24
    ja .name
    lodsw
    cmp ax,5000
    ja .invalid
.name:
    mov bx,9
.char:
    lodsb
    call valid_char
    jc .invalid
    dec bx
    jnz .char
    lodsb
    test al,al
    jnz .invalid
    loop .entry
    newer candidate+4,generation
    jbe .out
    mov al,[slot_letter]
    mov [active_slot],al
    mov di,profile
    mov si,candidate
    mov cx,profile_size
    jmp copy_local
.invalid:
    mov byte [save_error],2
.out:
    ret

save_profile:
    mov al,[active_slot]
    xor al,3
    mov [slot_letter],al
    increment32 generation
    mov si,profile
    call checksum
    mov [signature],dx
    mov dx,slot_name
    xor cx,cx
    mov ah,3ch
    int 21h
    jc .fail
    mov bx,ax
    mov dx,profile
    mov cx,profile_size
    mov ah,40h
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop bx
    jc .close_error
    popf
    jc .fail
    cmp bx,profile_size
    jne .fail
    mov al,[slot_letter]
    mov [active_slot],al
    mov byte [save_error],0
    ret
.close_error:
    popf
.fail:
    mov byte [save_error],1
    ret

copy_local:
    push es
    push ds
    pop es
    rep movsb
    pop es
    ret

valid_char:
    cmp al,' '
    je .yes
    cmp al,'-'
    je .yes
    cmp al,'0'
    jb .no
    cmp al,'9'
    jbe .yes
    cmp al,'A'
    jb .no
    cmp al,'Z'
    ja .no
.yes:
    clc
    ret
.no:
    stc
    ret

; Tie order follows $9216. Only a human can own a record.
update_records:
    mov byte [record_winner],0
    xor bp,bp
    mov si,7c5eh
    call .consider
    cmp byte [players],2
    jne .done
    inc bp
    mov si,7e66h
    call .consider
.done:
    ret
.consider:
    call read_clock
    movzx di,byte [track]
    imul di,12
    add di,records
    cmp byte [custom],0
    je .compare
    add di,set_records-records
.compare:
    cmp ax,[di]
    ja .out
    mov [di],ax
    add di,2
    imul si,bp,10
    add si,player1
    mov cx,10
    call copy_local
    mov ax,bp
    inc ax
    mov [record_winner],al
.out:
    ret

; Pause hardware handlers before file I/O and resume for the result controls.
commit_result:
    cmp byte [practice],0
    jne .out
    call update_records
    cmp byte [record_winner],0
    je .out
    cmp byte [custom],0
    je .original
    mov byte [set_dirty],1
    ret
.original:
    call uninstall
    call save_profile
    call install
    mov byte [controls],255
    mov byte [lastkey],0
.out:
    ret

name_buffer times 10 db 0
name_target dw 0
name_length db 0
entry_hint db 'ENTER SAVE   ESC CANCEL',0
entry_title db 'RIDER '
entry_number db '1   NAME',0
empty_prompt db 'TYPE UP TO 9 CHARACTERS',0
save_warning db 'SAVE FAILED - MEMORY ONLY',0
bad_warning db 'DAMAGED SAVE IGNORED',0
record_title db 'COURSE RECORDS',0
record_hint db 'LEFT RIGHT PAGE   ESC BACK',0
record_text db 'RECORD',0
function_hint db 'F1 P1  F2 P2  F3 TIMES  F4 CREDITS',0
single_title db 'KIKSTART II   -   SINGLE',0
credits_hint db 'ANY KEY FOR MENU',0

edit_name:
    mov [name_target],si
    mov [entry_number],al
    mov byte [name_length],0
.draw:
    call clear_menu
    mov di,61*320+104
    mov si,entry_title
    mov al,M_GOLD
    call text
    mov di,91*320+120
    movzx bx,byte [name_length]
    mov byte [name_buffer+bx],0
    mov si,name_buffer
    mov al,M_WHITE
    call text
    cmp byte [name_length],9
    je .full
    add di,8*320
    mov cx,7
    mov al,M_CYAN
    rep stosb
.full:
    mov di,121*320+68
    mov si,empty_prompt
    mov al,M_CYAN
    call text
    mov di,150*320+68
    mov si,entry_hint
    mov al,M_PALE
    call text
    call present
    call menu_key
    cmp al,27
    je .out
    cmp al,13
    je .accept
    cmp al,8
    je .erase
    cmp al,'a'
    jb .validate
    cmp al,'z'
    ja .draw
    sub al,32
.validate:
    call valid_char
    jc .draw
    movzx bx,byte [name_length]
    cmp bx,9
    jae .draw
    test bx,bx
    jnz .store
    cmp al,' '
    je .draw
.store:
    mov [name_buffer+bx],al
    inc byte [name_length]
    jmp .draw
.erase:
    cmp byte [name_length],0
    je .draw
    dec byte [name_length]
    jmp .draw
.accept:
    movzx bx,byte [name_length]
    test bx,bx
    jz .draw
.pad:
    cmp bx,9
    jae .save
    mov byte [name_buffer+bx],' '
    inc bx
    jmp .pad
.save:
    mov si,name_buffer
    mov di,[name_target]
    mov cx,9
    call copy_local
    call save_profile
.out:
    ret

clear_menu:
    mov di,40*320
    mov al,M_DARK
    mov cx,160*320
    rep stosb
    ret

record_page:
    call clear_menu
    mov di,45*320+104
    mov si,record_title
    cmp byte [custom],0
    je .title
    mov si,set_rec_title
.title:
    mov al,M_GOLD
    call text
    movzx bx,byte [page_index]
    mov bp,60*320+8
.row:
    imul si,bx,24
    add si,names
    cmp byte [custom],0
    je .named
    mov al,bl
    add al,65
    mov [set_label],al
    mov si,set_label
.named:
    mov di,bp
    mov al,M_WHITE
    call text
    imul si,bx,12
    add si,records
    cmp byte [custom],0
    je .time
    add si,set_records-records
.time:
    mov ax,[si]
    push ax
    add si,2
    mov di,bp
    add di,176
    mov al,M_CYAN
    call text
    pop ax
    mov di,bp
    add di,256
    mov cl,M_GOLD
    call print_score
    add bp,10*320
    inc bx
    cmp bp,180*320+8
    jb .row
    mov di,186*320+56
    mov si,record_hint
    mov al,M_PALE
    call text
    call present
    call menu_key
    cmp ah,4bh
    je .change
    cmp ah,4dh
    je .change
    cmp al,32
    jne .back
.change:
    xor byte [page_index],12
    jmp record_page
.back:
    ret

menu_key:
    cmp byte [testmode],6
    jne .profile
    mov ax,27
    ret
.profile:
    cmp byte [testmode],7
    jne .live
    mov si,[key_stream]
    lodsb
    mov [key_stream],si
    xor ah,ah
    ret
.live:
    jmp music_key

; Isolated regression test. /R writes two names and synthetic times, /L
; exports the profile that was actually loaded by a new DOS process.
key_stream dw test_names
test_names db 'majl',8,'kl',13,'rider-222X',13,'cancel',27,27
export_file db 'LOADED.BIN',0
record_image db 'RECORDS.VGA',0
profile_test:
    cmp byte [testmode],8
    je .export
    mov si,player1
    mov al,'1'
    call edit_name
    mov si,player2
    mov al,'2'
    call edit_name
    mov si,player1
    mov al,'1'
    call edit_name
    ; A: equal to default, faster computer is ineligible.
    store32 fs:7c5eh,1c001c21h
    mov byte [fs:7c62h],28
    store32 fs:7e66h,1c001c20h
    mov byte [fs:7e6ah],28
    call update_records
    ; B: equal human times of 40.00 go to player 2.
    mov byte [players],2
    mov byte [track],1
    mov byte [fs:7c5eh],32
    call update_records
    ; X: player 1 beats player 2. Repeat a slower attempt.
    mov byte [track],23
    mov byte [fs:7c5eh],31
    call install
    call commit_result
    mov byte [fs:7c5eh],33
    call commit_result
    call uninstall
    call record_page
    mov dx,record_image
    call dump_screen
    jmp quit
.export:
    mov dx,export_file
    call create
    mov dx,profile
    mov cx,profile_size
    call write
    mov dx,save_error
    mov cx,1
    call write
    mov ah,3eh
    int 21h
    jmp quit
