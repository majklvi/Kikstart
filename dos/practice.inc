; Practice on the real track. Never modify the course or the series results.
practice db 0
pr_target db 16
pr_start db 0
pr_speed db 0
pr_speeds db 64,128,192,248
pr_family equ ed_heights+4*201
pr_title db 'PRACTICE  ',0
pr_pos db 'AT ',0
pr_run db 'START ',0
pr_hint db 'UP DOWN SPEED ',0
pr_keys db 'ARROWS MOVE  PGUP PGDN OBJECT  ENTER',0
pr_live db 'PRACTICE    R RETRY    T SELECT',0

; Seek backwards from 12 columns before the selected target.
; Column 0 is the normal starting position, even on a dense edited track.
practice_find:
    movzx bx,byte [pr_target]
    sub bx,12
    jbe .origin
.try:
    mov al,[initial+470h+bx]
    xor si,si
.check:
    test byte [initial+870h+bx+si],8
    jz .prev
    cmp al,[initial+470h+bx+si]
    jne .prev
    inc si
    cmp si,6
    jb .check
    jmp .store
.prev:
    dec bx
    jnz .try
.origin:
    xor bx,bx
.store:
    mov [pr_start],bl
    ret

practice_init:
    cmp byte [practice],0
    je .done
    movzx bx,byte [pr_start]
    mov al,[initial+470h+bx]
    mov ah,al
    mov [fs:48h],ax
    mov al,bl
    sub al,6
    mov ah,al
    mov [fs:40h],ax
    movzx bx,byte [pr_speed]
    mov al,[pr_speeds+bx]
    mov ah,al
    mov [fs:4ah],ax
.done:
    ret

practice_return:
    call silence
    call uninstall
    mov byte [controls],255
    mov byte [lastkey],0
%ifdef AT286
    cmp byte [prepared],0
    je .pick
    call race_course
.pick:
%endif
    call practice_pick
    jc seek_menu
    jmp loaded

practice_strip:
    mov di,96*320+36
    mov si,pr_live
    mov al,GOLD
    call text
    jmp present

pr_digits:
    xor ah,ah
    mov bl,100
    div bl
    push ax
    call number
    pop ax
    mov al,ah
    aam
    push ax
    mov al,ah
    call number
    pop ax
    jmp number

pr_object:
    movzx si,byte [initial+0a70h+bx]
    mov al,[pr_family+si]
    ret

practice_pick:
    call init_state
    mov byte [fs:6ah],27          ; show flames, as in the editor preview
.redraw:
    call practice_find
    mov al,[pr_target]
    sub al,19
    mov [fs:40h],al
    mov al,[pr_start]
    sub al,6
    mov [fs:41h],al
    xor di,di
    mov ax,DARK*257
    mov cx,32000
    rep stosw
    xor bp,bp
    call lane
    inc bp
    call lane
    xor di,di
    mov ax,DARK*257
    mov cx,28*160
    rep stosw
    mov di,96*320
    mov cx,36*160
    rep stosw
    mov di,24*320+159
    mov ax,GOLD*257
    mov cx,4
    rep stosw
    mov di,96*320+159
    mov cx,4
    rep stosw
    mov di,129*320+55
    mov ax,CYAN*257
    mov cx,4
    rep stosw
    mov di,4*320+12
    mov si,pr_title
    mov al,GOLD
    call text
    call track_name
    mov al,WHITE
    call text
    mov di,15*320+12
    mov si,pr_pos
    mov al,PALE
    call text
    mov al,[pr_target]
    call pr_digits
    movzx bx,byte [pr_target]
    call pr_object
    movzx si,al
    imul si,18
    add si,ed_table
    add di,16
    mov al,GOLD
    call text
    mov di,103*320+12
    mov si,pr_keys
    mov al,PALE
    call text
    mov di,117*320+12
    mov si,pr_run
    mov al,CYAN
    call text
    mov al,[pr_start]
    call pr_digits
    add di,40
    mov si,pr_hint
    mov al,PALE
    call text
    movzx bx,byte [pr_speed]
    mov al,[pr_speeds+bx]
    call pr_digits
    call present
    cmp byte [testmode],14
    jne .read
    mov si,[pr_script]
    lodsw
    mov [pr_script],si
    cmp ax,13
    jne .key
    mov dx,pr_screen
    call dump_screen
    jmp .accept
.read:
    xor ah,ah
    int 16h
.key:
    cmp al,27
    je .cancel
    cmp al,13
    je .accept
    cmp al,32
    je .accept
    movzx bx,byte [pr_target]
    cmp ah,48h
    je .faster
    cmp ah,50h
    je .slower
    cmp ah,47h
    je .home
    cmp ah,4fh
    je .end
    cmp ah,4bh
    je .left
    cmp ah,4dh
    je .right
    cmp ah,49h
    je .previous
    cmp ah,51h
    jne .redraw
    mov dx,1
    jmp .search
.previous:
    mov dx,-1
.search:
    add bx,dx
    cmp bx,2
    jb .home
    cmp bx,253
    ja .end
    call pr_object
    cmp al,23
    je .search
    mov ah,al
    dec bx
    call pr_object
    inc bx
    cmp al,ah
    je .search
    jmp .select
.left:
    dec bx
    cmp bx,2
    jae .select
.home:
    mov bx,2
    jmp .select
.right:
    inc bx
    cmp bx,253
    jbe .select
.end:
    mov bx,253
.select:
    mov [pr_target],bl
    jmp .redraw
.faster:
    inc byte [pr_speed]
    jmp .wrap
.slower:
    dec byte [pr_speed]
.wrap:
    and byte [pr_speed],3
    jmp .redraw
.cancel:
    stc
    ret
.accept:
    clc
    ret

; /P runs the real menu shortcut, picker and all start lookups. Also trace
; a full training race after a restart and force a record-eligible result.
pr_script dw pr_actions
pr_actions dw 4700h,4b00h,4f00h,4d00h,4900h,4700h,5100h,5100h,5100h,5100h,4d00h,4b00h,4800h,4800h,5000h,13
    dw 4700h,5100h,4800h,4800h,13
pr_screen db 'PICK.VGA',0
pr_race db 'TRAIN.VGA',0
pr_file db 'TRAIN.BIN',0
practice_test:
    cmp byte [custom],0
    jne .custom
    call init_state
    call practice_init
    mov al,127
    call step
    call init_state
    call practice_init
    call render
    mov dx,pr_race
    call dump_screen
    mov dx,pr_file
    call create
    mov [tracehandle],bx
    mov dx,practice
    mov cx,4
    call write
    mov word [frame],8000
.loop:
    mov bx,[tracehandle]
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,22
    call write
    pop ds
    cmp byte [finished],0
    jne .check
    mov al,127
    call step
    dec word [frame]
    jnz .loop
.check:
    mov byte [custom],1
    mov byte [fs:7c5eh],28
    mov byte [fs:7c5fh],29
    call commit_result
    mov bx,[tracehandle]
    mov dx,record_winner
    mov cx,1
    call write
    mov dx,set_dirty
    call write
    mov ah,3eh
    int 21h
    mov dx,pr_all
    call create
    mov [tracehandle],bx
    mov byte [track],0
.track:
    call load_course
    mov byte [pr_target],2
.next:
    call practice_find
    mov bx,[tracehandle]
    mov dx,pr_start
    mov cx,1
    call write
    inc byte [pr_target]
    cmp byte [pr_target],254
    jb .next
    inc byte [track]
    cmp byte [track],24
    jb .track
    mov ah,3eh
    int 21h
    ; A custom night track with only one fire. Exercise T through scan and
    ; the normal exit/reopen path, with the timer and keyboard installed.
    mov byte [track],0
    mov byte [ed_weather],2
    push es
    push cs
    pop es
    mov di,ed_tracks+2
    mov cx,254
    xor al,al
    rep stosb
    pop es
    mov word [ed_tracks+50],8f8eh
    call race_course
    call close_asset
    store32 pr_screen,'CPIC'
    call install
    mov al,14h
    call scan
    jmp restart.event
.custom:
    call init_state
    call practice_init
    mov dx,pr_custom
    call create
    mov dx,practice
    mov cx,4
    call write
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,12
    call write
    mov dx,0f200h
    mov cx,256
    call write
    pop ds
    mov ah,3eh
    int 21h
    jmp quit
pr_custom db 'CPRAC.BIN',0
pr_all db 'STARTS.BIN',0
