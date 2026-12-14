bits 16
%include "cpu.inc"
org 100h
%include "colors.inc"
; CS code, FS race state, ES back buffer. The PSP owns the contiguous block.
%define STRIDE 2368
%define BLOCK 24*STRIDE
%define PIT 23804
start:
    cld
    mov ax,[2]
    mov bx,cs
    sub ax,bx
    cmp ax,MEMORY
    jb memory_error
    ; Return the unused part of the COM allocation, including during tests.
    mov bx,MEMORY
    mov ah,4ah
    int 21h
    jc memory_error
    mov ax,cs
    add ax,1000h
%ifdef AT286
    ; SS addresses the translated RAM. Reserve DB00..EBFF for EGA and stack.
    mov ss,ax
    mov sp,0ec00h
%else
    mov fs,ax
%endif
    add ax,1000h
    mov es,ax
    cmp word [82h],0x542f          ; /T automated replay
    sete byte [testmode]
    cmp word [82h],0x532f
    jne .courses
    mov byte [testmode],6
.courses:
    cmp word [82h],0x432f          ; /C all courses
    jne .bench
    mov byte [testmode],5
.bench:
    cmp word [82h],0x562f          ; /V optional RAW, display timing
    jne .timed
    mov byte [video_probe],1
    cmp word [85h],'RA'
    jne .bench_mode
    mov byte [sync_video],0
%ifdef AT286
    mov word [video_file+1],'RA'
    mov byte [video_file+3],'W'
%else
    mov word [video_file],'RA'
    mov byte [video_file+2],'W'
%endif
    jmp .bench_mode
.timed:
    cmp word [82h],0x422f          ; /B timed reference race
    jne .open
.bench_mode:
    mov byte [testmode],3
.open:
    cmp word [82h],0x522f
    jne .reload
    mov byte [testmode],7
.reload:
    cmp word [82h],0x4c2f
    jne .profile
    mov byte [testmode],8
.profile:
    cmp word [82h],0x552f          ; /U replays /S after loading a custom set
    jne .regular
    mov byte [testmode],6
.regular:
    cmp byte [testmode],7
    jb .normal
    store32 slot_name,'TREC'
    mov word [slot_name+4],'06'
.normal:
    cmp byte [testmode],0
    je .data
    cmp byte [testmode],7
    jb .data
.load:
    call load_profile
.data:
    cmp word [82h],0x452f
    jne .start
    mov byte [testmode],9
.start:
    cmp word [82h],0x442f
    jne .game
    mov byte [testmode],10
.game:
    cmp word [82h],0x412f
    jne .open_game
    mov byte [testmode],11
    mov byte [track],7
.open_game:
    cmp word [82h],0x4d2f
    jne .mix
    mov byte [testmode],12
.mix:
    cmp word [82h],0x472f
    jne .notghost
    mov byte [testmode],15
    mov byte [track],0
.notghost:
    cmp word [82h],0x502f
    jne .check_mix
    mov byte [testmode],14
.check_mix:
    cmp word [82h],0x4a2f
    jne .file
    mov byte [testmode],13
    cmp word [85h],'FM'
    jne .file
    mov byte [adlib],1
    mov word [mix_name],'FM'
.file:
    cmp word [82h],0x4b2f
    jne .config
    mov byte [testmode],16
    mov byte [cfg_name],'T'
.config:
    cmp byte [testmode],0
    jne .open_data
    call choose_sound
    call load_profile
    call cfg_load
.open_data:
    call bios_count
    mov [load_times],ax
    call load_assets
    cmp word [82h],0x552f          ; /U must override the newly loaded defaults
    jne .title
    call custom_series
.title:
    mov si,asset_title
    call open_asset
%ifdef AT286
    mov ax,0dh
%else
    mov ax,13h
%endif
    int 10h
    mov byte [video],1
    call palette
    call picture
    cmp byte [testmode],12
    je music_test
    cmp byte [testmode],13
    je .title_music
    cmp byte [testmode],0
    jne .skip
.title_music:
    call menu_music
    call music_key
    cmp al,27
    je quit
.skip:
menu:
    mov si,asset_menu
    call open_asset
    mov byte [gh_active],0
    call palette
    call picture
    call bios_count
    sub ax,[load_times]
    mov [load_times],ax
    cmp byte [testmode],16
    je controls_test
    cmp byte [testmode],7
    je profile_test
    cmp byte [testmode],8
    je profile_test
    cmp byte [testmode],10
    je disk_test
    cmp byte [testmode],0
    jne .no_music
    cmp byte [music_part],0
    je .no_music
    mov word [ready],0
    mov byte [paused],0
    call menu_music
.no_music:
    mov byte [practice],0
    mov byte [ed_pending],0
    call options
    call silence
    mov byte [music_part],1
    cmp byte [ed_pending],0
    jne editor
    call reset_series
    cmp byte [series],0
    je .selected
    call choose_leg
.selected:
    mov si,asset_bikes
    call open_asset
    mov ax,cs
    add ax,6000h
    mov cx,42*504*2
    call load_segment
    cmp byte [testmode],5
    je tour
    call race_course
    cmp byte [practice],0
    je loaded
    call practice_pick
    jc seek_menu
    jmp loaded

load_rows:
    mov ax,cs
    add ax,3000h
    mov cx,BLOCK
    call load_segment
    add ax,1000h
    mov cx,BLOCK
    call load_segment
    add ax,1000h
    mov cx,20*STRIDE
    call load_segment
    ret
loaded:
    call close_asset
    cmp byte [testmode],15
    je ghost_test
    call ghost_open
    cmp byte [testmode],0
    je .play
    cmp byte [testmode],13
    je .play
    cmp byte [testmode],11
    je sound_test
    cmp byte [testmode],14
    je practice_test
    cmp byte [testmode],6
    je series_test
    cmp byte [testmode],1
    je replay
    cmp byte [testmode],3
    je .play
    mov byte [players],2
    mov word [frame],12
    mov al,32
    call scan
.play:
%ifdef AT286
    cmp byte [testmode],0
    je .prepare
    cmp byte [testmode],3
    jne .install
.prepare:
    call planar_prepare
.install:
%endif
    call install
restart:
    call silence
    call sound_setup
    call init_state
    call practice_init
    call ghost_reset
    call video_start
    mov word [ready],97
    mov byte [go_ticks],24
    mov byte [paused],0
    mov byte [taps],0
    mov byte [event],0
    mov byte [ticks],0
    mov word [elapsed],0
    mov word [lost],0
    mov word [skipped],0
    mov word [frame_no],1394
    call render
.loop:
    cli
    cmp byte [ticks],0
    jne .tick
    sti
    hlt
.tick:
    sti
    cmp byte [ticks],0
    je .loop
    dec byte [ticks]
    cmp byte [testmode],2
    jne .event
    call test_keys
.event:
    cmp byte [testmode],13
    jne .read_event
    call mix_keys
.read_event:
    xor al,al
    xchg al,[event]
    cmp al,1
    je exit_race
    cmp byte [video_probe],0
    jne .go
    cmp al,42h                    ; F8 during races only
    jne .ghost_key
    xor byte [sync_video],1
    mov byte [video_notice],60
    jmp .go
.ghost_key:
    cmp al,22h                    ; G
    jne .notghost
    xor byte [gh_visible],1
    jmp .go
.notghost:
    cmp al,14h                    ; T
    jne .pause_key
    cmp byte [practice],0
    jne practice_return
.pause_key:
    cmp al,19h                    ; P
    jne .check
    cmp byte [finished],0
    jne .loop
    xor byte [paused],1
    mov byte [taps],0
    call silence
    call render
    jmp .loop
.check:
    cmp al,13h                    ; R
    je restart
    cmp al,10h                    ; Q, pause only the score
    jne .master
    cmp byte [finished],0
    jne .loop
    call toggle_music
    jmp .go
.master:
    cmp al,32h                    ; M
    jne .go
    xor byte [mute],1
    call silence
.go:
    cmp byte [paused],0
    jne .loop
    cmp byte [finished],0
    je .active
    cmp al,1ch
    je advance
    jmp .loop
.active:
    cmp word [ready],0
    je .running
    call start_sound
    dec word [ready]
    mov byte [taps],0
    jmp .show
.running:
    cmp byte [video_notice],0
    je .race_sound
    dec byte [video_notice]
.race_sound:
    cmp byte [go_ticks],24
    jne .go_clock
    call silence
    call race_music
.go_clock:
    cmp byte [go_ticks],0
    je .input
    dec byte [go_ticks]
.input:
    call sample
    call stick_input
    cmp byte [testmode],13
    jne .benchmark
    mov al,127
    jmp .step
.benchmark:
    cmp byte [testmode],3
    jne .step
    mov bx,[frame_no]
    call reference
    inc word [frame_no]
.step:
    call step
    call ghost_capture
    cmp byte [testmode],3
    jne .normal
    cmp byte [video_probe],0
    je .full
    cmp word [frame_no],2055
    jae video_end
.full:
    cmp word [frame_no],4509
    jae bench_end
    jmp .paint
.normal:
    cmp byte [finished],0
    jne .last
    cmp byte [testmode],13
    je .paint
    cmp byte [testmode],0
    je .paint
    dec word [frame]
    jz test_end
.paint:
    call music_tick
    call audio
    cmp byte [testmode],13
    jne .show
    call mix_capture
    cmp word [mix_tick],300
    jae mix_end
.show:
    cmp byte [ticks],0
    je .last
.defer:
    inc word [skipped]
    jmp .loop
.last:
    cmp byte [finished],0
    je .draw
    call silence
    cmp byte [ed_active],0
    jne .draw
    call commit_result
    call ghost_finish
    cmp byte [series],0
    je .draw
    call record_leg
    call scoreboard
%ifdef AT286
    cmp byte [prepared],0
    je .loop
    call planar_cache
%endif
    jmp .loop
.draw:
    call render
    jmp .loop
exit_race:
%ifdef AT286
    mov byte [prepared],0
%endif
    call silence
    call uninstall
    mov byte [controls],255
    mov byte [lastkey],0
    cmp byte [ed_active],0
    jne editor_resume
seek_menu:
    jmp menu
quit:
    call silence
    call sb_remove
    mov ax,3
    int 10h
    mov ax,4c00h
    int 21h

memory_error:
    mov dx,memmsg
    jmp error
file_error:
    push cs
    pop ds
    call silence
    call sb_remove
    mov dx,badfile
error:
    cmp byte [video],0
    je .text
    mov ax,3
    int 10h
.text:
    mov ah,9
    int 21h
    mov ax,4c01h
    int 21h

load_segment:
    push ax
    mov bx,[handle]
    push ds
    mov ds,ax
    xor dx,dx
    call read
    pop ds
    pop ax
    ret
%include "loader.inc"
palette:
    mov dx,dac
    mov cx,1024
    mov bx,[handle]
    call read
%ifdef AT286
    jmp ega_palette
%else
    mov dx,3c8h
    xor al,al
    out dx,al
    inc dx
    mov si,dac
    mov cx,768
    rep outsb
    ret
%endif
picture:
    mov ax,es
    mov cx,64000
    call load_segment
    call present
    ret
present:
%ifdef AT286
    cmp byte [native],0
    jne planar_present
    cmp byte [testmode],1
    jne ega_present
    ret
%else
    cmp byte [video_race],0
    je copy_screen
    jmp video_present
copy_screen:
    push ds
    push es
    push es
    pop ds
    mov ax,0a000h
    mov es,ax
    xor si,si
    xor di,di
    move_pixels 32000
    cmp byte [cs:video_probe],0
    je .lower
    call video_middle
.lower:
    move_pixels 32000
    pop es
    pop ds
    ret
%endif
track_name:
    mov si,ed_game
    cmp byte [ed_active],0
    jne .done
    cmp byte [custom],0
    je .catalog
    mov al,[track]
    add al,65
    mov [set_label],al
    mov si,set_label
    ret
.catalog:
    movzx si,byte [track]
    imul si,24
    add si,names
.done:
    ret
options:
    mov byte [focus],0
.draw:
    call clear_menu
    mov di,44*320+24
    mov si,function_hint
    mov al,M_PALE
    call text
    mov di,68*320+32
    mov si,player1
    mov al,M_GOLD
    call text
    mov di,68*320+200
    mov si,player2
    mov al,M_CYAN
    call text
    mov di,78*320+16
    mov al,M_PALE
    mov cx,288
    rep stosb
    mov di,93*320+60
    mov si,save_warning
    mov al,M_GOLD
    cmp byte [save_error],1
    je .warning
    mov si,bad_warning
    cmp byte [save_error],2
    je .warning
    call set_menu
    jmp .settings
.warning:
    call text
.settings:
    cmp byte [series],0
    je .practice
    call show_choices
    jmp .info
.practice:
    mov di,117*320+76
    call track_name
    mov al,M_CYAN
    call text
.info:
    mov di,135*320+16
    mov si,mode_hint
    mov al,M_PALE
    call text
    mov si,music_enabled
    cmp byte [quiet],0
    jne .off_label
    mov al,M_CYAN
    cmp byte [music_off],0
    je .label
.off_label:
    mov si,music_disabled
    mov al,M_GOLD
.label:
    call text
    mov di,181*320+16
    mov si,hint
    mov al,M_PALE
    call text
    mov al,M_WHITE
    cmp byte [players],1
    jne .solo
    mov al,M_GOLD
.solo:
    mov di,56*320+24
    mov si,one
    call text
    mov al,M_WHITE
    cmp byte [players],2
    jne .duel
    mov al,M_GOLD
.duel:
    mov di,56*320+180
    mov si,two
    call text
    call draw_actions
    call present
    cmp byte [testmode],6
    jne .live
    mov si,[script_pos]
    lodsb
    mov [script_pos],si
    xor ah,ah
    cmp al,250
    jb .key
    je .capture
    mov ah,50h
    cmp al,251
    je .direction
    mov ah,48h
.direction:
    xor al,al
    jmp .key
.capture:
    mov al,[focus]
    add al,'0'
    mov [icon_num],al
    mov dx,icon_file
    call dump_screen
    jmp .draw
.live:
    cmp byte [testmode],14
    jne .not_practice
    mov ax,'Y'
    jmp .key
.not_practice:
    cmp byte [testmode],13
    je .read
    cmp byte [testmode],9
    jne .manual
    mov ax,5000h
    cmp byte [focus],2
    jne .key
    mov ax,13
    jmp .key
.manual:
    cmp byte [testmode],0
    je .read
    mov byte [series],0
    jmp .done
.read:
    call music_key
.key:
    cmp al,'3'
    jne .mode_key
    call controls_page
    jmp .draw
.mode_key:
    cmp al,9
    jne .actions
    xor byte [series],1
    jmp .draw
.actions:
    cmp ah,44h
    jne .source
    cmp byte [quiet],0
    jne .draw
    call toggle_music
    jmp .draw
.source:
    cmp ah,40h
    jne .disk
    xor byte [custom],1
    jmp .draw
.disk:
    cmp ah,41h
    je .dialog
    cmp ah,42h
    jne .editor
.dialog:
    call set_dialog
    jmp .draw
.editor:
    cmp ah,3fh
    jne .names
    mov byte [ed_pending],1
    ret
.names:
    cmp ah,3bh
    jne .p2
    mov si,player1
    mov al,'1'
    call edit_name
    jmp .draw
.p2:
    cmp ah,3ch
    jne .table
    mov si,player2
    mov al,'2'
    call edit_name
    jmp .draw
.table:
    cmp ah,3dh
    jne .credits
    call record_page
    jmp .draw
.credits:
    cmp ah,3eh
    jne .other
    ; Restore the original staff panel, then return to the pending selection.
    mov si,asset_menu
    call open_asset
    call palette
    call picture
    mov di,143*320
    mov cx,57*320
    mov al,M_DARK
    rep stosb
    mov di,167*320+88
    mov si,credits_hint
    mov al,M_CYAN
    call text
    call present
    call menu_key
    jmp .draw
.other:
    cmp al,27
    jne .start_key
    cmp byte [set_dirty],0
    je quit
    call clear_menu
    mov si,set_quit_warn
    call set_ask
    je quit
    jmp .draw
.start_key:
    cmp al,13
    je .activate
    cmp al,' '
    jne .shortcuts
.activate:
    xor al,al
    xchg al,[focus]
    cmp al,1
    jne .edit_test
    mov ah,3dh
    jmp .table
.edit_test:
    cmp al,2
    je .edit_action
    cmp al,3
    je .toggle
    cmp al,4
    jne .start_race
    mov ah,3bh
    cmp byte [players],1
    je .names
    mov ah,3ch
    jmp .p2
.edit_action:
    mov ah,3fh
    jmp .editor
.start_race:
    cmp byte [testmode],6
    jne .done
    mov dx,menu_image
    call dump_screen
    jmp .done
.shortcuts:
    cmp al,'1'
    je .single
    cmp al,'2'
    je .double
    cmp ah,4bh
    je .prev
    cmp ah,4dh
    je .next
    and al,0dfh
    cmp al,'Y'
    jne .random
    mov byte [series],0
    mov byte [practice],1
    mov byte [pr_target],16
    ret
.random:
    cmp al,'Z'
    jne .letter
    call shuffle
    jmp .draw
.letter:
    sub al,'A'
    cmp al,24
    jae .arrows
    mov [track],al
    cmp byte [series],0
    je .draw
    call append_choice
    jmp .draw
.prev:
    mov byte [series],0
    cmp byte [track],0
    jne .dec
    mov byte [track],24
.dec:
    dec byte [track]
    jmp .draw
.next:
    mov byte [series],0
    inc byte [track]
    cmp byte [track],24
    jb .draw
    mov byte [track],0
    jmp .draw
.arrows:
    cmp ah,48h
    jne .forward
    cmp byte [focus],0
    jne .back
    mov byte [focus],5
.back:
    dec byte [focus]
    jmp .draw
.forward:
    cmp ah,50h
    jne .draw
    inc byte [focus]
    cmp byte [focus],5
    jb .draw
    mov byte [focus],0
    jmp .draw
.toggle:
    xor byte [players],3
    jmp .draw
.single:
    mov byte [players],1
    jmp .draw
.double:
    mov byte [players],2
    jmp .draw
.done:
    ret

; Game clock and simultaneous PC/AT make/break controls. No DOS calls while hooked.
install:
    call sb_install
    push es
    mov ax,3509h
    int 21h
    mov [key_old],bx
    mov [key_old+2],es
    pop es
    mov dx,keyboard
    mov ax,2509h
    int 21h
clock_start:
    push es
    mov ax,3508h
    int 21h
    mov [timer_old],bx
    mov [timer_old+2],es
    pop es
    mov dx,timer
    mov ax,2508h
    int 21h
    cli
    mov ax,PIT
    call rate
    sti
    ret
rate:
    push ax
    test ax,ax                  ; leave the BIOS clock restoration in mode 3
    mov al,36h
    jz .set
%ifndef AT286
    cmp byte [video_probe],0
    je .set
%endif
    mov al,34h                  ; mode 2 gives an unambiguous single countdown
.set:
    out 43h,al
    pop ax
    out 40h,al
    mov al,ah
    out 40h,al
    ret
uninstall:
    call sb_remove
    mov byte [video_race],0
    call clock_stop
    push ds
    lds dx,[cs:key_old]
    mov ax,2509h
    int 21h
    pop ds
    ret
clock_stop:
    cli
    xor ax,ax
    call rate
    sti
    push ds
    lds dx,[cs:timer_old]
    mov ax,2508h
    int 21h
    pop ds
    ret
timer:
    push ax
    inc word [cs:elapsed]
    cmp byte [cs:ticks],8
    jb .queue
    inc word [cs:lost]
    jmp .clock
.queue:
    inc byte [cs:ticks]
.clock:
    add word [cs:frac],PIT
    jc .bios
    mov al,20h
    out 20h,al
    pop ax
    iret
.bios:
    pop ax
    jmp far [cs:timer_old]
keyboard:
    push ax
    push bx
    in al,60h
    call scan
    mov al,20h
    out 20h,al
    pop bx
    pop ax
    iret
scan:
    mov ah,al
    and al,7fh
    movzx bx,al
    mov bl,[cs:bindings+bx]
    test bl,bl
    jz .action
    test ah,80h
    jnz .up
    or [cs:taps],bl
    not bl
    and [cs:controls],bl
    jmp .ack
.up:
    or [cs:controls],bl
    jmp .ack
.action:
    cmp al,1
    je .handle
    cmp al,1ch
    je .handle
    cmp al,13h
    je .handle
    cmp al,19h
    je .handle
    cmp al,10h
    je .handle
    cmp al,42h
    je .handle
    cmp al,22h
    je .handle
    cmp al,14h
    je .handle
    cmp al,32h
    jne .ack
.handle:
    test ah,80h
    jnz .released
    cmp [cs:lastkey],al
    je .ack
    mov [cs:lastkey],al
    mov [cs:event],al
    jmp .ack
.released:
    cmp [cs:lastkey],al
    jne .ack
    mov byte [cs:lastkey],0
.ack:
    ret
; Preserve a press and release between two successive physics ticks.
sample:
    cli
    xor al,al
    xchg al,[taps]
    not al
    and al,[controls]
    sti
    ret
bindings:
%assign key 0
%rep 128
    db (key=77)*128+(key=75)*64+(key=57)*32+(key=72)*16+(key=32)*8+(key=30)*4+(key=33)*2+(key=17)
%assign key key+1
%endrep

init_state:
    store32 previous_surface,0
    push es
    push fs
    pop es
    xor di,di
    xor ax,ax
%ifdef AT286
    mov cx,0d900h/2
    rep stosw
    mov di,0ec00h
    mov cx,1400h/2
%else
    mov cx,32768
%endif
    rep stosw
    mov si,initial
    xor di,di
    mov cx,256
    rep movsb
    mov di,21d0h
    mov cx,370h
    rep movsb
    mov di,0ec00h
    mov cx,700h
    rep movsb
    mov al,[players]
    mov [es:20h],al
    mov di,7c00h
    mov al,28
    mov cx,1000
    rep stosb
    pop es
    call sb_samples
    mov byte [record_winner],0
    mov byte [finished],0
    ret

; DS maps 6502 addresses only inside the generated functions.
step:
    store32 falls,0
    push ax
    mov ax,[fs:4ah]
    mov [engines],ax
    mov al,[fs:23h]
    and al,1
    mov [parity],al
    pop ax
    push fs
    pop ds
    mov [0f9h],al
    xor bx,bx
    xor cx,cx
    xor dx,dx
    call sub_9573
    call sub_92b8
    call sub_92f7
    inc byte [23h]
    inc byte [6ah]
    cmp byte [6ah],192
    jb .phase
    mov byte [6ah],0
.phase:
    cmp word [42h],0
    jne .done
    cmp word [4ah],0
    jne .done
    mov byte [cs:finished],1
.done:
    push cs
    pop ds
    ret

%include "sound.inc"
%include "blaster.inc"
%include "music.inc"
; Draw both lanes before either bike. A high jump can overlap the dashboard.
render:
    xor di,di
%ifdef AT286
    cmp byte [prepared],0
    je .indexed
    call planar_clear
    jmp .cleared
.indexed:
    xor ax,ax
    ; The two views overwrite the whole interior. Only clear borders,
    ; the centre strip and the gaps around the two instrument panels.
    mov cx,2
.half:
    push cx
    mov cx,28*160
    rep stosw
    mov cx,68
.side:
    mov [es:di],ax
    mov [es:di+2],ax
    mov [es:di+4],ax
    mov [es:di+6],al
    mov [es:di+311],al
    mov [es:di+312],ax
    mov [es:di+314],ax
    mov [es:di+316],ax
    mov [es:di+318],ax
    add di,320
    loop .side
    pop cx
    cmp cx,1
    je .cleared
    mov cx,8*160
    rep stosw
    mov cx,1
    jmp .half
.cleared:
%else
    xor eax,eax
    mov cx,16000
    rep stosd
%endif
    xor bp,bp
    call lane
    inc bp
    call lane
    push fs
    pop ds
    xor bx,bx
    xor cx,cx
    call sub_9ba5
    call sub_a179
    push cs
    pop ds
%ifdef AT286
    cmp byte [native],0
    je .ordinary
    cmp byte [fast],0
    je .ordinary
    call atlas_huds
.ordinary:
%endif
    call ghost_draw
    ; Paint layer below outline below rider.
    mov bp,7
.next:
%ifdef AT286
    mov cx,bp
    inc cx
    mov al,[fs:0d015h]
    shr al,cl
%else
    bt word [fs:0d015h],bp
%endif
    jnc .skip
    movzx si,byte [fs:7ff8h+bp]
    cmp si,80h
    jae .normal
    add si,0c0h+37-7dh
.normal:
    cmp si,0eeh
    jb .index
    sub si,0eeh-0c0h-40
.index:
    sub si,0c0h
    cmp si,42
    jae .skip
    cmp bp,5
    jb .top
    add si,42
.top:
%ifdef AT286
    cmp byte [native],0
    je .indexed_sprite
    mov [bike_index],si
    imul si,315
    add si,32000
    jmp .position
.indexed_sprite:
%endif
    imul si,504
%ifdef AT286
.position:
%endif
    mov bx,bp
    shl bx,1
    movzx di,byte [fs:0d004h-4+bx]
    sub di,24
    movzx ax,byte [fs:0d005h-4+bx]
    sub ax,50
    call sprite
.skip:
    dec bp
    cmp bp,2
    jae .next
    cmp byte [paused],0
    jne .pause
    cmp byte [finished],0
    jne .result
    cmp word [ready],0
    jne .count
    cmp byte [go_ticks],0
    jne .go
    cmp byte [video_notice],0
    je .show_mode
    mov si,video_off
    cmp byte [sync_video],0
    je .banner
    mov si,video_on
    jmp .banner
.show_mode:
%ifdef AT286
    cmp byte [native],0
    je .mode
    cmp byte [fast],0
    je .mode
    cmp byte [series],0
    jne .mode
    cmp byte [center_dirty],0
    je present
.mode:
%endif
    cmp byte [practice],0
    jne practice_strip
    cmp byte [series],0
    je ghost_strip
    call series_strip
    jmp present
.go:
    mov si,go
    jmp .banner
.count:
    mov si,getset
    cmp byte [series],0
    je .countdown
    mov al,[leg]
    add al,'1'
    mov [stage_digit],al
    mov si,stage
.countdown:
    mov ax,[ready]
    dec ax
    shr ax,5
    cmp ax,3
    jb .number
    mov ax,2
.number:
    add al,'1'
    mov [count],al
    mov [stage_count],al
    jmp .banner
.pause:
    mov si,hold
    jmp .banner
.result:
    mov di,96*320+12
    mov si,winner1
    xor bx,bx
.compare:
    mov al,[fs:7c5eh+bx]
    cmp al,[fs:7e66h+bx]
    jb .outcome
    ja .lower
    inc bx
    cmp bx,2
    jne .digit
    inc bx
.digit:
    cmp bx,5
    jb .compare
    mov si,tie
    jmp .outcome
.lower:
    mov si,winner2
.outcome:
    mov al,GOLD
    call text
    mov di,96*320+124
    mov si,again
    jmp .ink
.banner:
    mov di,96*320+64
.ink:
    mov al,GOLD
    call text
    jmp present

; Input BP = lane index. ES = frame. Rows are in three <64K banks.
lane:
    imul di,bp,104*320
    push di
    add di,28*320+7
    movzx si,byte [fs:40h+bp]
    shl si,3
    movzx ax,byte [fs:54h+bp]
    add si,ax
    mov [scroll],si
%ifdef AT286
    cmp byte [native],0
    je .indexed
    call planar_rows
    jmp .objects
.indexed:
%endif
    mov ax,cs
    add ax,3000h
    mov bx,24
    call rows
    add ax,1000h
    mov bx,24
    call rows
    add ax,1000h
    mov bx,20
    call rows
%ifdef AT286
.objects:
%endif
    call moving
    pop di
    mov dx,di
%ifdef AT286
    cmp byte [native],0
    je .inset
    cmp byte [fast],0
    je .base
    call atlas_panel
    jc .timer
.base:
    call planar_panel
    mov al,RED
    test bp,bp
    jz .labels
    mov al,CYAN
    jmp .labels
.inset:
%endif
    ; Three inset panels. Keep the two 304 x 68 riding areas untouched.
    add di,320+7
    mov bx,25
.panel:
    mov al,DARK
    cmp bx,25
    jne .fill
    mov al,PALE
.fill:
    mov cx,304
    rep stosb
    mov byte [es:di-304],STEEL
    mov byte [es:di-201],STEEL
    mov byte [es:di-56],STEEL
    mov byte [es:di-1],STEEL
    add di,16
    dec bx
    jnz .panel
    mov di,dx
    add di,26*320+7
    mov al,RED
    test bp,bp
    jz .line
    mov al,CYAN
.line:
    mov cx,304
    rep stosb
%ifdef AT286
.labels:
%endif
    mov di,dx
    add di,5*320+116
    mov si,you
    cmp bp,0
    je .name
    mov si,rival
    cmp byte [players],1
    je .name
    mov si,second
.name:
    call text
    mov si,player1
    test bp,bp
    jz .identity
    mov si,player2
    cmp byte [players],2
    je .identity
    mov si,computer
.identity:
    mov al,WHITE
    call text
    mov di,dx
    add di,15*320+116
    mov al,GOLD
    mov bl,[fs:42h+bp]
    mov si,finish
    test bl,bl
    jnz .moving
    mov ax,bp
    inc ax
    cmp al,[record_winner]
    jne .normal_finish
    mov si,record_text
.normal_finish:
    mov al,GOLD
    jmp .status
.moving:
    mov si,respawn
    cmp bl,3
    je .status
    mov si,burn
    cmp bl,9
    je .status
    mov si,crash
    cmp bl,7
    jb .status
    call track_name
    add si,3
    mov al,PALE
    sub di,4
.status:
    call text
    mov di,dx
    add di,24*320+116
    movzx ax,byte [fs:40h+bp]
    add al,6
    shr al,1
    movzx cx,al
%ifdef AT286
    cmp byte [native],0
    je .progress
    call planar_progress
    jmp .timer
.progress:
%endif
    mov al,CYAN
    rep stosb
%ifdef AT286
.timer:
%endif
    mov di,dx
    add di,6*320+263
    mov si,7c5eh
    test bp,bp
    jz .clock
    add si,208h
.clock:
%ifdef AT286
    cmp byte [native],0
    je .normal_timer
    cmp byte [fast],0
    je .normal_timer
    test byte [cs:hud_flags+bp],1
    jnz .normal_timer
    call atlas_clock
    jmp .after_clock
.normal_timer:
%endif
    xor bx,bx
.digit:
    mov al,[fs:si+bx]
    cmp bx,2
    jne .num
    mov al,41
.num:
    mov ah,WHITE
    cmp byte [fs:42h+bp],3
    jne .paint
    mov ah,GOLD
.paint:
    call tall_glyph
    inc bx
    cmp bx,5
    jb .digit
%ifdef AT286
.after_clock:
%endif
    mov di,dx
    add di,5*320+12
%ifdef AT286
    cmp byte [native],0
    je .speed
    cmp byte [fast],0
    je .speed
    cmp byte [cs:hud_flags+bp],0
    je .skip_speed
    test byte [cs:hud_flags+bp],1
    jz .digits_only
.speed:
%endif
    mov si,speed
    mov al,PALE
    call text
%ifdef AT286
.digits_only:
%endif
    mov di,dx
    add di,5*320+82
    movzx ax,byte [fs:4ah+bp]
    mov bl,100
    div bl
    push ax
    call number
    pop ax
    movzx ax,ah
    mov bl,10
    div bl
    push ax
    call number
    pop ax
    mov al,ah
    call number
%ifdef AT286
    cmp byte [native],0
    je .bars_begin
    cmp byte [fast],0
    je .bars_begin
    cmp byte [cs:hud_flags+bp],2
    je .skip_speed
.bars_begin:
%endif
    mov di,dx
    add di,15*320+12
    movzx bx,byte [fs:4ah+bp]
    shr bx,3
    mov cx,32
.bars:
    mov al,STEEL
    test bx,bx
    jz .bar
    dec bx
    mov al,GREEN
    cmp cx,12
    ja .bar
    mov al,GOLD
    cmp cx,4
    ja .bar
    mov al,RED
.bar:
%ifdef AT286
    cmp byte [native],0
    je .slow
    call planar_bar
    jmp .next
.slow:
%endif
    mov ah,al
    mov [es:di],ax
    mov [es:di+320],ax
    mov [es:di+640],ax
    mov [es:di+960],ax
    mov [es:di+1280],ax
    mov [es:di+1600],ax
    test cl,3
    jnz .next
    mov byte [es:di+2240],PALE
.next:
    add di,3
    loop .bars
%ifdef AT286
.skip_speed:
%endif
    ret

number:
    add al,28
    mov ah,WHITE
    jmp glyph

tall_glyph:
%ifdef AT286
    cmp byte [cs:native],0
    jne planar_tall_glyph
%endif
    pusha
    movzx bx,al
    shl bx,3
    mov cx,8
.row:
    mov dl,[font+bx]
    mov dh,8
.bit:
    shl dl,1
    jnc .blank
    mov [es:di],ah
    mov [es:di+320],ah
.blank:
    inc di
    dec dh
    jnz .bit
    inc bx
    add di,632
    loop .row
    popa
    add di,8
    ret

rows:
    push ds
    mov ds,ax
    push si
.loop:
    move_pixels 304
    add si,STRIDE-304
    add di,16
    dec bx
    jnz .loop
    pop si
    pop ds
    ret

; One scan of the visible columns for springs, waves and fire.
moving:
    movzx si,byte [fs:6ah]
    movzx dx,byte [fire+si]
    shl dx,9
    add dx,fire+192
    imul si,5
    mov [phase_offset],si
    mov bx,[scroll]
    mov si,bx
    and bx,7
    neg bx
    add bx,7
    shr si,3
.column:
    and si,255
    movzx ax,byte [fs:0f200h+si]
    cmp al,131
    jb .advance
    cmp al,142
    jb .tile
    sub al,142
    cmp al,1
    ja .advance
    cmp dx,fire+192
    je .advance
    push si
    mov si,dx
    test al,al
    jz .half
    add si,8
.half:
    imul di,bp,33280
    add di,48*320
    add di,bx
    mov cx,32
    mov word [pitch],8
    jmp .line
.tile:
    push si
    sub ax,131
    mov si,ax
    imul di,bp,33280
    add di,bx
    shl si,1
    add di,[tile_y+si]
    shr si,1
    movzx si,byte [tile_id+si]
    add si,[phase_offset]
    movzx si,byte [tiles+si]
    shl si,6
    add si,tiles+960
    mov cx,8
    mov word [pitch],0
.line:
%ifdef AT286
    cmp byte [native],0
    je .pixels
    call planar_tile
    jmp .done
.pixels:
%endif
    push cx
    mov cx,8
.pixel:
    lodsb
    test al,al
    jz .skip
    cmp bx,7
    jl .skip
    cmp bx,311
    jge .skip
    mov [es:di],al
.skip:
    inc di
    inc bx
    loop .pixel
    sub bx,8
    add si,[pitch]
    add di,312
    pop cx
    loop .line
%ifdef AT286
.done:
%endif
    pop si
.advance:
    inc si
    add bx,8
    cmp bx,311
    jl .column
.out:
    ret
phase_offset dw 0
pitch dw 0
tile_y dw 64*320,64*320,64*320,56*320,56*320,56*320,48*320,48*320,48*320,88*320,88*320
tile_id db 2,3,4,2,3,4,2,3,4,0,1

; SI = sprite offset, DI = signed x, AX = signed y. Transparent index 0.
sprite:
    cmp di,296
    ja .out
%ifdef AT286
    cmp byte [native],0
    jne planar_sprite
%endif
    push ds
    mov bx,cs
    add bx,6000h
    mov ds,bx
    mov dx,ax
    imul ax,320
    add di,ax
    mov bx,21
.line:
    cmp dx,200
    jae .skip
    mov cx,24
.dot:
    lodsb
    test al,al
    jz .empty
    mov [es:di],al
.empty:
    inc di
    loop .dot
    add di,296
    jmp .next
.skip:
    add si,24
    add di,320
.next:
    inc dx
    dec bx
    jnz .line
    pop ds
.out:
    ret

; ASCII strings, C64 character shapes. AL = ink, DI = destination.
text:
    mov ah,al
.next:
    lodsb
    test al,al
    jz .end
    cmp al,' '
    je .space
    cmp al,':'
    je .colon
    cmp al,'?'
    je .unknown
    cmp al,'-'
    je .dash
    cmp al,'A'
    jae .alpha
    sub al,'0'-28
    jmp .paint
.colon:
    mov al,41
    jmp .paint
.unknown:
    mov al,27
    jmp .paint
.dash:
    mov al,39
    jmp .paint
.space:
    xor al,al
    jmp .paint
.alpha:
    sub al,64
.paint:
    call glyph
    jmp .next
.end:
    ret
glyph:
%ifdef AT286
    cmp byte [cs:native],0
    jne planar_glyph
%endif
    pusha
    movzx bx,al
    shl bx,3
    mov cx,8
.row:
    mov dl,[font+bx]
    mov dh,8
.bit:
    shl dl,1
    jnc .blank
    mov [es:di],ah
.blank:
    inc di
    dec dh
    jnz .bit
    inc bx
    add di,312
    loop .row
    popa
    add di,8
    ret

bios_count:
    push es
    mov ax,40h
    mov es,ax
    mov ax,[es:6ch]
    pop es
    ret
load_times times 25 dw 0
load_name db 'LOAD.BIN',0
tour:
    call sample_tiles
    mov dx,pathfile
    call create
    mov [pathhandle],bx
    mov dx,tourfile
    call create
    mov [tracehandle],bx
.next:
    call bios_count
    push ax
    call load_course
    call bios_count
    pop dx
    sub ax,dx
    movzx si,byte [track]
    shl si,1
    mov [load_times+2+si],ax
    call init_state
    mov word [frame],0
.run:
    mov al,127
    call step
    mov bx,[frame]
    shl bx,2
    copy32 fs:8000h+bx,fs:40h
    inc word [frame]
    cmp word [frame],118
    jne .check
    call render
    mov al,[track]
    add al,'A'
    mov [preview],al
    mov dx,preview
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
%ifdef AT286
    ; Count the extra race preparation, excluding both test renders.
    call bios_count
    push ax
    call planar_prepare
    call bios_count
    pop dx
    sub ax,dx
    movzx si,byte [track]
    shl si,1
    add [load_times+2+si],ax
    call render
    mov al,[preview]
    call ega_capture
    mov byte [prepared],0
%endif
.check:
    cmp byte [finished],1
    je .report
    cmp word [frame],8000
    jb .run
.report:
    mov bx,[pathhandle]
    mov cx,[frame]
    shl cx,2
    push ds
    push fs
    pop ds
    mov dx,8000h
    call write
    pop ds
    mov bx,[tracehandle]
    mov dx,frame
    mov cx,2
    call write
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,12
    call write
    mov dx,7c5eh
    mov cx,5
    call write
    mov dx,7e66h
    call write
    pop ds
    inc byte [track]
    cmp byte [track],24
    jb .next
    mov ah,3eh
    int 21h
    mov bx,[pathhandle]
    mov ah,3eh
    int 21h
    mov byte [track],0
    call test_limit
    mov byte [track],5
    call test_limit
    call boundaries
    mov dx,load_name
    call create
    mov dx,load_times
    mov cx,50
    call write
    mov ah,3eh
    int 21h
    jmp quit
cases:
%include "cases.inc"
cases_end:
casefile db 'CASES.BIN',0
boundaries:
    mov dx,casefile
    call create
    mov [pathhandle],bx
    mov bp,cases
.next:
    push ds
    push fs
    pop ds
    xor bx,bx
.clear:
    mov byte [bx],0
    inc bl
    jnz .clear
    mov al,[cs:bp+2]
    mov [68h],al
    mov al,[cs:bp+3]
    mov [64h],al
    mov al,[cs:bp+4]
    mov [48h],al
    mov al,[cs:bp+5]
    mov [4ah],al
    mov al,[cs:bp+6]
    mov [0f9h],al
    mov al,[cs:bp+7]
    mov [42h],al
    ; Spring template $83..$85 has flags E0 and height 32 on all samples.
    store32 0f206h,00858483h
    store32 0f006h,00e0e0e0h
    mov si,0ec06h
    mov cx,4
.height:
    store32 si,00202020h
    add si,256
    loop .height
    xor dx,dx
    call word [cs:bp]
    mov bx,[cs:pathhandle]
    mov dx,42h
    mov cx,1
    call write
    mov dx,4ch
    call write
    pop ds
    add bp,8
    cmp bp,cases_end
    jb .next
    mov ah,3eh
    int 21h
    ret
limitfile db 'LIMIT-A.BIN',0
test_limit:
    call load_course
    call init_state
    mov al,[track]
    add al,'A'
    mov [limitfile+6],al
    mov dx,limitfile
    call create
    mov [pathhandle],bx
    mov word [frame],0
.run:
    mov ax,[frame]
    cmp ax,6000
    jae file_error
    cmp ax,10
    jb .gas
    cmp ax,20
    jb .brake
    cmp ax,180
    jae .brake
    mov al,0afh
    jmp .step
.gas:
    mov al,7fh
    jmp .step
.brake:
    mov al,0bfh
.step:
    call step
    mov bx,[pathhandle]
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,22
    call write
    mov dx,7c5eh
    mov cx,2
    call write
    mov dx,7c61h
    call write
    mov dx,7e66h
    call write
    mov dx,7e69h
    call write
    pop ds
    inc word [frame]
    cmp byte [finished],0
    je .run
    mov ah,3eh
    int 21h
    ret
tourfile db 'TOUR.BIN',0
pathfile db 'PATHS.BIN',0
pathhandle dw 0
tilesfile db 'TILES.BIN',0
sample_tiles:
    mov dx,tilesfile
    call create
    mov [pathhandle],bx
    mov si,0
.columns:
    mov ax,si
    add ax,131
    mov [fs:0f200h+si],al
    inc si
    cmp si,13
    jb .columns
    mov byte [fs:6ah],0
    xor bp,bp
.phase:
    mov di,48*320
    mov cx,48*320
    xor al,al
    rep stosb
    call moving
    mov si,48*320+7
    mov di,0
    push ds
    push es
    pop ds
    mov dx,48
.row:
    mov cx,104
    rep movsb
    add si,216
    dec dx
    jnz .row
    xor dx,dx
    mov cx,48*104
    mov bx,[cs:pathhandle]
    call write
    pop ds
    inc byte [fs:6ah]
    cmp byte [fs:6ah],192
    jb .phase
    mov ah,3eh
    int 21h
    ret
preview db 'A.VGA',0

bench_end:
    call silence
    call uninstall
    mov dx,statsfile
    call create
    mov dx,elapsed
    mov cx,6
    call write
    mov dx,finished
    mov cx,1
    call write
    mov ah,3eh
    int 21h
    jmp quit
reference:
    mov al,255
    cmp bx,1412
    jb .done
    mov al,127
    cmp bx,1491
    jb .done
    cmp bx,1495
    jae .done
    mov al,95
.done:
    ret

; /T captures the race state after each input, plus a frame of the jump.
replay:
    call init_state
    mov dx,tracefile
    call create
    mov [tracehandle],bx
    mov word [frame],1394
.loop:
    mov bx,[frame]
    call reference
    call step
    call render
    mov bx,[tracehandle]
    push ds
    push fs
    pop ds
    mov dx,40h
    mov cx,50
    call write
    mov dx,7c5eh
    mov cx,5
    call write
    mov dx,7e66h
    call write
    pop ds
    mov dx,takeoff
    cmp word [frame],1490
    je .capture
    mov dx,landing
    cmp word [frame],1585
    je .capture
    mov dx,fallshot
    cmp word [frame],1650
    je .capture
    mov dx,recoveryshot
    cmp word [frame],1747
    je .capture
    mov dx,remountshot
    cmp word [frame],1748
    je .capture
    cmp word [frame],1509
    jne .next
    mov dx,snapshot
.capture:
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
.next:
    inc word [frame]
    cmp word [frame],4509
    jb .loop
    mov al,[finished]
    mov [check],al
    mov al,57
    call scan
    mov al,57+128
    call scan
    call sample
    mov [check+7],al
    call sample
    mov [check+8],al
    mov byte [players],2
    call init_state
    mov al,77
    call scan
    mov al,[controls]
    call step
    mov ax,[fs:4ah]
    mov [check+1],ax
    mov al,77+128
    call scan
    mov al,32
    call scan
    mov al,[controls]
    call step
    mov ax,[fs:4ah]
    mov [check+3],ax
    ; Run the real countdown, speaker and twelve live ticks before reporting.
    mov byte [testmode],2
    call install
    jmp exit_race
test_end:
    call silence
    call uninstall
    mov ax,[fs:4ah]
    mov [check+5],ax
    mov bx,[tracehandle]
    mov dx,check
    mov cx,17
    call write
    mov ah,3eh
    int 21h
    jmp quit
; Inject PC key make/break bytes through the normal scan and action handlers.
; Run once during the live countdown, then allow the restarted race to finish.
test_keys:
    inc byte [key_phase]
    mov al,[key_phase]
    cmp al,1
    je .combo
    cmp al,2
    je .brake
    cmp al,3
    je .pause
    cmp al,4
    je .resume
    cmp al,5
    je .restart
    cmp al,6
    je .verify
    cmp al,7
    je .second
    mov al,[sync_video]
    mov [check+16],al
    mov byte [testmode],4
    ret
.second:
    mov al,[sync_video]
    mov [check+15],al
    jmp .toggle
.combo:
    mov al,77
    call scan
    mov al,72
    call scan
    mov al,33
    call scan
    call sample
    mov [check+9],al
    ret
.brake:
    mov al,77+128
    call scan
    mov al,72+128
    call scan
    mov al,33+128
    call scan
    mov al,75
    call scan
    call sample
    mov [check+10],al
    ret
.pause:
    mov al,19h
    call scan
    mov al,99h
    jmp scan
.resume:
    mov al,[paused]
    mov [check+11],al
    mov al,75+128
    call scan
    mov al,57
    call scan
    mov al,57+128
    call scan
    jmp .pause
.restart:
    call sample
    mov [check+12],al
    mov al,77
    call scan
    mov al,77+128
    call scan
    mov al,13h
    call scan
    mov al,93h
    jmp scan
.verify:
    call sample
    mov [check+13],al
    mov al,[ready]
    mov [check+14],al
.toggle:
    mov al,42h
    call scan
    mov al,0c2h
    jmp scan
create:
    xor cx,cx
    mov ah,3ch
    int 21h
    jc file_error
    mov bx,ax
    ret
write:
    mov ah,40h
    int 21h
    jc file_error
    cmp ax,cx
    jne file_error
    ret

tracefile db 'TRACE.BIN',0
statsfile db 'STATS.BIN',0
frame_no dw 0
elapsed dw 0
lost dw 0
skipped dw 0
snapshot db 'JUMP.VGA',0
recoveryshot db 'RECOVER.VGA',0
remountshot db 'REMOUNT.VGA',0
fallshot db 'FALL.VGA',0
takeoff db 'TAKEOFF.VGA',0
landing db 'LAND.VGA',0
%ifdef AT286
bank_segment dw 0
memmsg db 'Kikstart II EGA requires 512 KiB free DOS memory.',13,10,'$'
%include "ega.inc"
%else
memmsg db 'Kikstart II requires 448 KiB free DOS memory.',13,10,'$'
%endif
badfile db 'I/O error. Check game data and the current directory.',13,10,'$'
track db 0
one db '1  VS COMPUTER',0
two db '2  TWO PLAYERS',0
hint db 'A-X TRACK  Y TRAIN  3 KEYS  ESC EXIT',0
music_enabled db 'MUSIC',0
music_disabled db 'OFF',0
you db '01 ',0
second db '02 ',0
rival db '02 ',0
computer db 'COMPUTER',0
finish db 'FINISH',0
speed db 'SPEED',0
respawn db 'RECOVERY  X2',0
crash db 'CRASH',0
burn db 'FIRE',0
getset db '     GET READY  '
count db '3',0
stage db '    LEG '
stage_digit db '1 OF 5    '
stage_count db '3',0
go db '           GO',0
hold db ' P - RESUME    ESC MENU',0
winner1 db '01 WINS',0
winner2 db '02 WINS',0
tie db 'DRAW',0
again db 'ENTER RETRY   ESC MENU',0
tracehandle dw 0
frame dw 0
check times 17 db 0
key_phase db 0
video db 0
testmode db 0
players db 1
ready dw 0
go_ticks db 0
finished db 0
paused db 0
mute db 0
controls db 255
taps db 0
event db 0
lastkey db 0
ticks db 0
frac dw 0
timer_old dd 0
key_old dd 0
scroll dw 0
dac times 768 db 0
ega_colors times 256 db 0
initial times 0b70h db 0
%include "records.inc"
%include "series.inc"
%include "sets.inc"
%include "editor.inc"
%include "panel.inc"
%include "practice.inc"
%include "ghost.inc"
%include "controls.inc"
%include "video.inc"
%include "logic.inc"

absolute $
set_data resb 4
set_gen resd 1
ed_weather resb 24
ed_tracks resb 6144
set_records resb 24*12
set_crc resw 1
set_size equ $-set_data
%include "buffers.inc"
%ifdef AT286
%define COM_LIMIT 0xfe00
%else
%define COM_LIMIT 0xf600
%endif
%if $-$$ > COM_LIMIT
    %error Not enough space for COM stack
%endif
