; Five independent legs. Scores are unsigned hundredths (max total 49990).
series db 1
leg db 0
hidden db 0
sequence db 0,1,2,3,4
splits times 10 dw 0
totals dw 0,0
arrival times 15 dw 0
seed dw 0
choices db 'SERIES   A   B   C   D   E',0
mode_hint db 'TAB MODE    Z RANDOM    F10 ',0
series_title db 'KIKSTART II    -    SERIES',0
headers db 'COURSE',0
sum_label db 'TOTAL',0
next_hint db 'ENTER NEXT   R RETRY   ESC MENU',0
end_hint db 'ENTER REPLAY   R RETRY   ESC MENU',0
score_text db '000:00',0
; 250 captures the selected icon, 251/252 send Down/Up.
test_script db 'ZAFHFX',250,251,250,251,250,251,250,251,250,251
            db 252,13,251,13,251,251,251,13,251,251,251,13,13
script_pos dw test_script
series_trace db 'LEGS.BIN',0
series_file db 'SERIES.BIN',0
score_image db 'RESULT.VGA',0
menu_image db 'CHOICE.VGA',0

; Appending the sixth choice drops the oldest one, including after a draw.
append_choice:
    mov dx,[sequence+1]
    mov [sequence],dx
    mov dx,[sequence+3]
    mov [sequence+2],dx
    mov [sequence+4],al
    mov byte [hidden],0
    ret

shuffle:
    xor ah,ah
    int 1ah
    xor [seed],dx
    mov cx,5
.pick:
    imul ax,[seed],25173
    add ax,13849
    mov [seed],ax
    cmp ax,65520
    jae .pick
    xor dx,dx
    mov bx,24
    div bx
    mov al,dl
    call append_choice
    loop .pick
    mov byte [hidden],1
    mov byte [series],1
    ret

show_choices:
    xor bx,bx
.letter:
    mov al,[sequence+bx]
    add al,'A'
    cmp byte [hidden],0
    je .known
    mov al,'?'
.known:
    imul si,bx,4
    mov [choices+9+si],al
    inc bx
    cmp bx,5
    jb .letter
    mov di,112*320+120
    mov bx,5
.box:
    push di
    mov dx,18
.line:
    mov al,52
    mov cx,22
    rep stosb
    add di,298
    dec dx
    jnz .line
    pop di
    add di,32
    dec bx
    jnz .box
    mov di,117*320+55
    mov si,choices
    mov al,M_CYAN
    call text
    ret

reset_series:
    mov byte [leg],0
    mov di,splits
    push es
    push cs
    pop es
    xor ax,ax
    mov cx,27
    rep stosw
    pop es
    ret

choose_leg:
    movzx bx,byte [leg]
    mov al,[sequence+bx]
    mov [track],al
    ret

; Encoded digits start at 28. Ignore the colon at offset 2.
read_clock:
    xor ax,ax
    xor bx,bx
.loop:
    imul ax,10
    movzx dx,byte [fs:si+bx]
    sub dx,28
    add ax,dx
    inc bx
    cmp bx,2
    jne .next
    inc bx
.next:
    cmp bx,5
    jb .loop
    ret

; Recompute the totals so R can replace the current leg without double counting.
record_leg:
    movzx di,byte [leg]
    shl di,2
    mov si,7c5eh
    call read_clock
    mov [splits+di],ax
    mov si,7e66h
    call read_clock
    mov [splits+di+2],ax
    store32 totals,0
    xor bx,bx
.sum:
    mov ax,[splits+bx]
    cmp ax,9999
    jne .add
    dec ax
.add:
    mov si,bx
    and si,2
    add [totals+si],ax
    add bx,2
    cmp bx,10*2
    jb .sum
    ret

; AX = time, DI = display location, CL = colour.
print_score:
    push bx
    push cx
    mov bx,10
    mov si,5
.digit:
    xor dx,dx
    div bx
    add dl,'0'
    mov [score_text+si],dl
    dec si
    cmp si,3
    jne .next
    dec si
.next:
    test si,si
    jns .digit
    pop cx
    pop bx
    mov si,score_text
%ifdef AT286
    cmp byte [native],0
    je .normal
    cmp byte [fast],0
    je .normal
    cmp byte [center_dirty],0
    je atlas_total
.normal:
%endif
    mov al,cl
    call text
    ret

scoreboard:
    xor di,di
    mov al,DARK
    mov cx,64000
    rep stosb
    mov di,12*320+56
    mov si,series_title
    mov al,GOLD
    call text
    mov di,33*320+44
    mov si,headers
    mov al,PALE
    call text
    mov di,33*320+128
    mov si,player1
    mov al,RED
    call text
    mov di,33*320+208
    mov si,player2
    cmp byte [players],2
    je .second
    mov si,computer
.second:
    mov al,CYAN
    call text
    mov di,46*320+24
    mov cx,272
    mov al,STEEL
    rep stosb
    xor bx,bx
.row:
    imul di,bx,16*320
    add di,54*320+44
    mov al,bl
    add al,29
    mov ah,PALE
    call glyph
    add di,16
    mov al,[sequence+bx]
    inc al
    cmp bl,[leg]
    jbe .known
    cmp byte [hidden],0
    je .known
    mov al,27
.known:
    mov ah,GOLD
    call glyph
    cmp bl,[leg]
    ja .next
    add di,64
    imul si,bx,4
    mov ax,[splits+si]
    mov cl,RED
    call print_score
    add di,32
    imul si,bx,4
    mov ax,[splits+si+2]
    mov cl,CYAN
    call print_score
.next:
    inc bx
    cmp bx,5
    jb .row
    cmp byte [record_winner],0
    je .total
    movzx di,byte [leg]
    imul di,16*320
    add di,54*320+86
    mov si,record_text
    mov al,GOLD
    call text
.total:
    mov di,133*320+24
    mov cx,272
    mov al,STEEL
    rep stosb
    mov di,141*320+44
    mov si,sum_label
    mov al,WHITE
    call text
    mov di,141*320+140
    mov ax,[totals]
    mov cl,WHITE
    call print_score
    mov di,141*320+220
    mov ax,[totals+2]
    call print_score
    cmp byte [leg],4
    jne .more
    mov di,160*320+132
    mov si,winner1
    mov ax,[totals]
    cmp ax,[totals+2]
    jb .winner
    mov si,winner2
    ja .winner
    mov si,tie
.winner:
    mov al,GOLD
    call text
    mov si,end_hint
    mov di,181*320+28
    jmp .hint
.more:
    mov si,next_hint
    mov di,181*320+36
.hint:
    mov al,PALE
    call text
    jmp present

advance:
    cmp byte [series],0
    je restart
    call silence
    call uninstall
    mov byte [controls],255
    mov byte [lastkey],0
    inc byte [leg]
    cmp byte [leg],5
    jb .load
    call reset_series
.load:
    call choose_leg
    call race_course
    ; $91ab resets the fire cycle, but leaves the PAL tick and crash state.
    ; Keep them in the restart image so retrying the leg is deterministic.
    cmp byte [leg],0
    je loaded
    mov al,[fs:23h]
    add al,161
    mov [initial+23h],al
    push es
    push ds
    push cs
    pop es
    push fs
    pop ds
    mov si,56h
    mov di,initial+56h
    mov cx,8
    rep movsb
    mov si,60h
    mov di,initial+60h
    mov cx,10
    rep movsb
    mov si,6ch
    mov di,initial+6ch
    mov cx,6
    rep movsb
    pop ds
    pop es
    jmp loaded

; /S fast-forward with the same input as /C. Use the normal next-leg path.
series_test:
    cmp byte [leg],0
    jne .start
    mov dx,series_trace
    call create
    mov [tracehandle],bx
.start:
    call init_state
    mov word [frame],8000
.loop:
    mov al,127
    call step
    cmp word [frame],8000-117
    jne .trace
    mov al,[leg]
    add al,'1'
    mov [hud_num],al
    cmp byte [custom],0
    je .visible
    mov byte [hidden],1
    mov word [hud_file],'CU'
.visible:
    call render
    mov dx,hud_file
    call dump_screen
%ifdef AT286
    call planar_prepare
    call render
    mov ax,[hud_file]
    mov [hud_ega],ax
    mov al,[hud_num]
    mov [hud_ega+3],al
    mov dx,hud_ega
    call ega_save_named
    mov byte [prepared],0
%endif
    mov byte [hidden],0
.trace:
    mov bx,[tracehandle]
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,22
    call write
    pop ds
    movzx bx,byte [leg]
    imul bx,6
    mov ax,8000
    sub ax,[frame]
    mov [arrival+bx+4],ax
    cmp byte [fs:42h],0
    je .lower
    inc word [arrival+bx]
.lower:
    cmp byte [fs:43h],0
    je .check
    inc word [arrival+bx+2]
.check:
    cmp byte [finished],1
    je .done
    dec word [frame]
    jnz .loop
    jmp file_error
.done:
    call record_leg
    call scoreboard
    cmp byte [leg],4
    je .report
    call install
    jmp advance
.report:
    mov bx,[tracehandle]
    mov ah,3eh
    int 21h
    mov dx,score_image
    call dump_screen
    mov dx,series_file
    call create
    mov dx,sequence
    mov cx,5+20+4+30
    call write
    mov ah,3eh
    int 21h
    jmp quit

dump_screen:
    call create
    push ds
    push es
    pop ds
    xor dx,dx
    mov cx,64000
    call write
    pop ds
    mov ah,3eh
    int 21h
    ret
