; Synchronise only timed races. Never wait for VGA in menu or fast tests.
%ifdef AT286
video_on db '       EGA SYNC ON',0
video_off db '       EGA SYNC OFF',0
%else
video_on db '       VGA SYNC ON',0
video_off db '       VGA SYNC OFF',0
%endif
video_notice db 0
video_middle_time dw 0
video_middle_status db 0
video_race db 0
sync_video db 1
video_probe db 0
%ifdef AT286
video_file db 'ESYN.BIN',0
%else
video_file db 'VGA.BIN',0
%endif
video_log:
    dw 0                     ; number of transfers
video_fallback dw 0
video_sync db 0
    db 0
video_cal times 8 dw 0,0     ; ticks to first active pixel, period
video_size equ $-video_log
video_start:
    cmp byte [testmode],0
    je .live
    cmp byte [testmode],3
    jne .done
.live:
    mov byte [video_notice],0
    mov word [video_log],0
    mov byte [video_race],1
%ifndef AT286
    cmp byte [video_probe],0
    je .done
    mov al,[sync_video]
    mov [video_sync],al
    mov di,video_cal
.sample:
    call video_edge
    jc .done
    call video_time
    mov bp,ax
    mov bx,[elapsed]
    mov dx,3dah
.active:
    call video_timeout
    jc .done
    in al,dx
    test al,1
    jnz .active
    call video_delta
    mov [di],ax
    call video_edge
    jc .done
    call video_delta
    mov [di+2],ax
    add di,4
    cmp di,video_cal+32
    jb .sample
%endif
.done:
    ret

; The 50 Hz IRQ remains enabled. Fall back to the original unsynchronised
; path if the status bit is stuck on a VGA clone or emulator.
video_edge:
    mov dx,3dah
    mov bx,[elapsed]
.end:
    call video_timeout
    jc .done
    in al,dx
    test al,8
    jnz .end
.start:
    call video_timeout
    jc .done
    in al,dx
    test al,8
    jz .start
.done:
    ret
video_timeout:
    mov ax,[elapsed]
    sub ax,bx
    cmp ax,2
    jae .fail
    clc
    ret
.fail:
    inc word [video_fallback]
    mov byte [sync_video],0
    mov byte [video_notice],60
    stc
    ret

%ifdef AT286
video_end:
    call silence
    call uninstall
    mov dx,video_file
    call create
    mov dx,elapsed
    mov cx,6
    call write
    mov dx,video_log
    mov cx,4
    call write
    mov ah,3eh
    int 21h
    jmp quit
%else
; Latch the same mode-2 counter that drives the simulation.
video_time:
    pushf
    cli
    xor al,al
    out 43h,al
    in al,40h
    mov ah,al
    in al,40h
    xchg al,ah
    popf
    ret
video_delta:
    call video_time
    sub ax,bp
    neg ax
    jns .done
    add ax,PIT
.done:
    ret

; Called at row 100 with DS pointing to the back buffer. Only the probe
; adds I/O between the two 32,000-byte transfers. BP holds the PIT latch.
video_middle:
    cmp byte [cs:video_race],0
    je .out
    cmp word [cs:frame_no],1394
    jbe .out
    in al,dx
    mov [cs:video_middle_status],al
    call video_delta
    mov [cs:video_middle_time],ax
.out:
    ret

video_present:
    cmp byte [video_probe],0
    je .normal
    cmp word [video_log],660
    jae .normal
    cmp word [frame_no],1394
    ja .sample
.normal:
    cmp byte [sync_video],0
    je copy_screen
    push bx
    push dx
    call video_edge
    pop dx
    pop bx
    jmp copy_screen
.sample:
    pusha
    imul si,[video_log],12
    add si,100h
    mov ax,[frame_no]
    dec ax
    mov [fs:si],ax
    mov ax,[fs:4ah]
    mov [fs:si+2],ax
    mov dx,3dah
    in al,dx
    mov [fs:si+4],al
    cmp byte [sync_video],0
    je .copy
    call video_edge
.copy:
    call video_time
    mov bp,ax
    in al,dx
    mov [fs:si+5],al
    push si
    call copy_screen
    pop si
    in al,dx
    mov [fs:si+7],al
    call video_delta
    mov [fs:si+10],ax
    mov al,[video_middle_status]
    mov [fs:si+6],al
    mov ax,[video_middle_time]
    mov [fs:si+8],ax
    inc word [video_log]
    popa
    ret

video_end:
    call silence
    call uninstall
    mov dx,video_file
    call create
    mov dx,video_log
    mov cx,video_size
    call write
    mov dx,elapsed
    mov cx,6
    call write
    imul cx,[video_log],12
    push ds
    push fs
    pop ds
    mov dx,100h
    call write
    pop ds
    mov ah,3eh
    int 21h
    jmp quit
%endif
