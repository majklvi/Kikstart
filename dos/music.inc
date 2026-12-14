; The two original packed scores. The last three menu bytes are the pickup.
menu_lead equ music_data
menu_bass equ music_data+32
race_lead equ music_data+64
race_bass equ music_data+96
menu_score equ music_data+128
race_score equ menu_score+1024
music_off db 0
music_pos dw 0
music_phase db 0
music_part db 0
music_gate db 0
mono_note dw 0
held_notes dw 0,0,0
race_patch equ menu_patch+27

menu_music:
    mov si,menu_patch
    mov byte [music_part],0
    jmp music_reset
race_music:
    mov si,race_patch
    mov byte [music_part],1
music_reset:
    mov word [music_pos],0
    mov byte [music_phase],0
    mov byte [row_mask],0
    mov word [mono_note],0
    store32 held_notes,0
    mov word [held_notes+4],0
    cmp byte [adlib],0
    je .done
    xor bx,bx
.loop:
    call program_channel
    inc bx
    cmp bx,3
    jb .loop
.done:
    ret

; Preserve the sequencer when Q is pressed. Start signals have their own gate.
toggle_music:
    xor byte [music_off],1
    mov word [mono_note],0
    cmp word [ready],0
    jne .done
    cmp byte [adlib],0
    jne .fm
    jmp silence
.fm:
    xor bx,bx
.loop:
    xor ax,ax
    cmp byte [music_off],0
    jne .emit
    cmp byte [mute],0
    jne .emit
    cmp byte [paused],0
    jne .emit
    imul si,bx,2
    mov ax,[held_notes+si]
.emit:
    call sound_out
    inc bx
    cmp bx,3
    jb .loop
.done:
    ret

; A nonzero gate marks a new note even if its pitch repeats.
music_note:
    imul di,bx,2
    mov [held_notes+di],ax
    cmp byte [adlib],0
    je .done
    cmp byte [music_part],0
    je .send
    push ax
    xor ax,ax
    call sound_out
    pop ax
.send:
    call sound_out
.done:
    ret

music_tick:
    mov word [mono_note],0
    mov byte [music_gate],0
    cmp byte [music_off],0
    jne .end
    cmp byte [mute],0
    jne .end
    cmp byte [music_part],0
    jne race_tick
    mov si,[music_pos]
    mov bx,si
    and bx,1
    xor bx,1
    cmp byte [music_phase],0
    jne .note
    xor ax,ax
    call music_note
    jmp .bass
.note:
    cmp byte [music_phase],1
    jne .lead
    add si,1021
    and si,1023
    mov dl,[menu_score+si]
    movzx si,dl
    and si,15
    shl si,1
    mov ax,[menu_lead+si]
    mov byte [music_gate],3
    call music_note
    movzx si,dl
    shr si,4
    shl si,1
    push bx
    mov bx,2
    mov ax,[menu_bass+si]
    call music_note
    pop bx
.lead:
    cmp byte [music_phase],6
    je .bass
    shl bx,1
    mov ax,[held_notes+bx]
    jmp .pc
.bass:
    mov ax,[held_notes+4]
.pc:
    cmp byte [adlib],0
    jne .next
    xor bx,bx
    call sound_out
.next:
    inc byte [music_phase]
    cmp byte [music_phase],7
    jb .end
    mov byte [music_phase],0
    inc word [music_pos]
    and word [music_pos],1023
.end:
    ret

; Race step 8 plays byte 0. Index 1 means no new attack.
race_tick:
    inc byte [music_phase]
    and byte [music_phase],7
    jnz .mix
    mov si,[music_pos]
    mov dl,[race_score+si]
    inc byte [music_pos]
    movzx si,dl
    and si,15
    cmp si,1
    je .low
    shl si,1
    mov ax,[race_lead+si]
    mov bx,1
    or byte [music_gate],1
    call music_note
.low:
    movzx si,dl
    shr si,4
    cmp si,1
    je .mix
    shl si,1
    mov ax,[race_bass+si]
    mov bx,2
    or byte [music_gate],2
    call music_note
.mix:
    ; PC speaker reserves at least half the row for engines and all impacts.
    mov al,[music_phase]
    test al,al
    jnz .keep
    mov al,[music_gate]
    mov [row_mask],al
.keep:
    mov al,[music_phase]
    cmp al,2
    jae .bass
    test byte [row_mask],1
    jz .done
    mov ax,[held_notes+2]
    jmp .set
.bass:
    cmp al,4
    jae .done
    test byte [row_mask],2
    jz .done
    mov ax,[held_notes+4]
.set:
    mov [mono_note],ax
.done:
    ret
row_mask db 0

; Menu waits use IRQ0 alone. BIOS still owns the keyboard and text entry.
music_key:
    mov byte [ticks],0
    call clock_start
.wait:
    mov ah,1
    int 16h
    jnz .read
    cli
    cmp byte [ticks],0
    jne .tick
    sti
    hlt
    jmp .wait
.tick:
    dec byte [ticks]
    sti
    call music_tick
    cmp byte [testmode],13
    jne .wait
    inc word [menu_ticks]
    mov si,[key_test_ptr]
    mov ax,[menu_ticks]
    cmp ax,210
    ja .timeout
    cmp ax,[si]
    jne .wait
    movzx di,byte [key_count]
    mov al,[track]
    mov [key_tracks+di],al
    mov al,[music_off]
    mov [key_pauses+di],al
    imul di,2
    mov ax,[music_pos]
    imul ax,7
    movzx bx,byte [music_phase]
    add ax,bx
    mov [key_phases+di],ax
    inc byte [key_count]
    mov cx,[si+2]
    add word [key_test_ptr],4
    mov ah,5
    int 16h
    jmp .wait
.timeout:
    call clock_stop
    jmp file_error
.read:
    call clock_stop
; Czech DOS maps the unshifted number row to accented characters.
bios_key:
    xor ah,ah
    int 16h
    cmp ah,2
    jb .done
    cmp ah,11
    ja .done
    mov al,ah
    add al,'1'-2
    cmp ah,11
    jne .done
    mov al,'0'
.done:
    ret

; /M advances both complete songs twice per device and exports actual pitch changes.
music_file db 'MUSIC.BIN',0
music_test:
    mov dx,music_file
    call create
    mov [tracehandle],bx
.device:
    call sound_setup
    call menu_music
    mov word [frame],7168
    call .pass
    call .pass
    call silence
    call race_music
    mov word [frame],2048
    call .pass
    call .pass
    call silence
    xor byte [adlib],1
    jnz .device
    mov bx,[tracehandle]
    mov ah,3eh
    int 21h
    jmp quit
.pass:
    push es
    push fs
    pop es
    xor di,di
    mov bp,[frame]
.tick:
    push di
    call music_tick
    cmp byte [music_part],0
    je .save
    cmp byte [adlib],0
    jne .save
    mov ax,[mono_note]
    xor bx,bx
    call sound_out
.save:
    pop di
    mov si,voices
    mov cx,3
    rep movsw
    mov al,[music_gate]
    stosb
    dec bp
    jnz .tick
    pop es
    mov bx,[tracehandle]
    push ds
    push fs
    pop ds
    xor dx,dx
    mov cx,di
    call write
    pop ds
    ret

; /J exercises the normal title clock, countdown, racing mix and Q key handling.
mix_name db 'PCMIX.BIN',0
mix_tick dw 0
menu_ticks dw 0
key_test_ptr dw key_test
; BIOS keyboard buffer: title, music pause/resume, Q, left, A, start.
key_test dw 100,1c0dh,140,4400h,152,4400h,164,1071h,176,4b00h,188,1e61h,200,1c0dh,0
key_count db 0
key_tracks times 7 db 0
key_pauses times 7 db 0
key_phases times 7 dw 0
mix_keys:
    cmp word [mix_tick],100
    je .q
    cmp word [mix_tick],150
    jne .done
.q:
    mov al,10h
    call scan
    call scan                 ; ignore typematic
    mov al,90h
    call scan
.done:
    ret

mix_capture:
    imul di,[mix_tick],14
    add di,4000h
    push es
    push fs
    pop es
    mov si,music_pos
    movsw
    movsb
    mov al,[music_off]
    stosb
    mov si,voices
    mov cx,5
    rep movsw
    pop es
    inc word [mix_tick]
    ret
mix_end:
    call silence
    call uninstall
    mov dx,mix_name
    call create
    mov dx,key_count
    mov cx,29
    call write
    push ds
    push fs
    pop ds
    mov dx,4000h
    mov cx,300*14
    call write
    pop ds
    mov ah,3eh
    int 21h
    jmp quit
